// A watched build owns one reusable Veyra compiler. A failed edit leaves
// the previous file and its revision untouched.
import { createCompiler } from '@veyra-lang/veyra/compiler'
import {
  readFileSync as read,
  writeFileSync as write,
  watchFile,
  unwatchFile,
  lstatSync,
  statSync,
  mkdtempSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { emitUnits } from './units.mjs'

// Only the file CLI resolves paths. An in-memory compilation never
// reads from disk. Keep explicit source units in their supplied order.
export function localSources(roots, compiler) {
  if (!roots.some(unit => unit.source.includes('import') && unit.source.includes('from')))
    return roots
  compiler ??= createCompiler(read(new URL(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))))
  const active = new Set()
  const seen = new Set()
  const ordered = []
  let total = 0
  function identity(name) {
    if (name === '-') return name
    const s = statSync(name, { bigint: true })
    return s.dev + ':' + s.ino
  }
  const files = new Map(roots.map(unit => [identity(unit.name), unit]))
  function visit(unit, id) {
    if (seen.has(id)) return
    active.add(id)
    total += Buffer.byteLength(unit.source) + (seen.size || active.size > 1 ? 3 : 0)
    if (total > 2097152 || files.size > 256)
      throw RangeError('Too many or too large Veyra sources.')
    for (const { path, offset } of compiler.importPaths(unit.source, unit.name)) {
      function problem(code, message) {
        const prefix = Buffer.from(unit.source)
          .subarray(0, offset)
          .toString()
          .split(/\r\n?|\n/)
        return Object.assign(Error(message + ' ' + path), {
          file: unit.name,
          line: prefix.length,
          column: prefix.at(-1).length + 1,
          code,
        })
      }
      if (unit.name === '-') throw problem('V8022', 'A relative import needs a named source.')
      let child = dirname(unit.name)
      const parts = path.split('/')
      let info
      for (const [i, part] of parts.entries()) {
        child = join(child, part)
        info = lstatSync(child, { bigint: true, throwIfNoEntry: false })
        if (!info || !(i === parts.length - 1 ? info.isFile() : info.isDirectory()))
          throw problem('V8022', 'Expected a regular local .vey source without symbolic links.')
      }
      const key = info.dev + ':' + info.ino
      if (active.has(key)) throw problem('V8023', 'Cyclic source import of')
      if (!files.has(key)) {
        if (files.size >= 256 || info.size > 2097152n - BigInt(total))
          throw problem('V8002', 'Too many or too large Veyra sources at')
        files.set(key, { name: child, source: read(child, 'utf8') })
      }
      visit(files.get(key), key)
    }
    active.delete(id)
    seen.add(id)
    ordered.push(unit)
  }
  for (const root of roots) visit(root, identity(root.name))
  return ordered
}

function stamp(name) {
  const item = lstatSync(name, { throwIfNoEntry: false, bigint: true })
  return item ? [item.dev, item.ino, item.mtimeNs, item.ctimeNs, item.size].join('/') : null
}
export function develop(initial, path, settings, { outputPath, print, json, linkNative }) {
  let compiler
  const { watch, native, strip, maxBytes, entry, budget, scalar, library, emitC, show } = settings
  const target = resolve(path)
  const options = {
    optimize: settings.optimize,
    cpu: settings.cpu,
    threads: settings.threads,
    maxBytes: maxBytes ?? 256 * 1024 * 1024,
    budget,
    simd: !scalar,
    library,
    prefix: settings.prefix,
    emitC,
    entry: entry || 'main',
    show,
  }
  let previous,
    revision = 0
  let expected = stamp(target)
  function build(inputs) {
    const start = performance.now()
    const engine = 'veyrac'
    compiler ??= createCompiler(read(new URL(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))))
    const artifact = emitUnits(
      compiler,
      inputs,
      {
        optimize: options.optimize,
        checked: settings.checked,
        maxBytes: options.maxBytes,
        simd: !scalar,
        budget: budget || 0,
        metadata: !strip,
        threads: settings.threads,
        ...(native && !library ? { entry: options.entry, show: show ?? undefined } : {}),
        ...(library ? { prefix: options.prefix } : {}),
      },
      library ? 'library' : native ? 'program' : 'wasm',
    )
    const emitted = performance.now()
    outputPath(target, inputs)
    let bytes
    if (library)
      bytes = linkNative(artifact, target, {
        ...options,
        sources: inputs.map(unit => unit.name),
      }).bytes
    else {
      // Stage on the destination volume. Readers can observe the old
      // complete file or the new one. A failed compiler leaves no partial file.
      const dir = mkdtempSync(join(dirname(target), '.veyra-'))
      try {
        const tmp = join(dir, emitC ? 'program.c' : native ? 'program' : 'program.wasm')
        if (native) bytes = linkNative(artifact, tmp, options).bytes
        else {
          write(tmp, artifact.bytes, { flag: 'wx' })
          bytes = artifact.bytes.length
        }
        outputPath(target, inputs)
        if (watch && expected !== stamp(target))
          throw Error('The output changed outside this build. Stop and choose another output file.')
        renameSync(tmp, target)
        expected = stamp(target)
      } finally {
        rmSync(dir, { force: true, recursive: true })
      }
    }
    const ms = performance.now() - start
    const info = {
      ok: true,
      path,
      bytes,
      compiler: engine,
      revision: ++revision,
      compileMs: emitted - start,
      totalMs: ms,
      watch,
      workspaceBytes: compiler?.workspaceBytes ?? 0,
    }
    print(
      info,
      path +
        ' · ' +
        bytes +
        ' bytes · ' +
        engine +
        ' · ' +
        ms.toFixed(2) +
        ' ms' +
        (watch ? '\nWatching for changes. Stop with Ctrl+C.' : ''),
    )
    return info
  }
  if (!watch) return build(localSources(initial, compiler))
  let timer,
    closed = false
  const names = new Set(initial.map(i => i.name))
  function refresh(first = false) {
    if (closed) return
    try {
      const roots = first
        ? initial
        : initial.map(({ name }) => ({ name, source: read(name, 'utf8') }))
      const files = localSources(roots, compiler)
      const current = new Set(files.map(file => file.name))
      for (const name of names)
        if (!current.has(name)) {
          unwatchFile(name, dirty)
          names.delete(name)
        }
      for (const name of current)
        if (!names.has(name)) {
          watchFile(name, { interval: 90 }, dirty)
          names.add(name)
        }
      if (
        previous?.length === files.length &&
        files.every(
          ({ name, source }, i) => previous[i].name === name && previous[i].source === source,
        )
      )
        return
      previous = files
      build(files)
    } catch (error) {
      const report = {
        ok: false,
        watch: true,
        revision,
        code: error.code ?? 'V0001',
        file: error.file,
        line: error.line,
        column: error.column,
        error: error.message,
      }
      if (json) console.log(JSON.stringify(report))
      else console.error(String(error) + '\nOutput unchanged. Waiting for the next save.')
    }
  }
  const dirty = () => {
    clearTimeout(timer)
    timer = setTimeout(() => refresh(), 35)
  }
  function stop() {
    if (closed) return
    closed = true
    clearTimeout(timer)
    for (const name of names) unwatchFile(name, dirty)
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
  for (const name of names) watchFile(name, { interval: 90 }, dirty)
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  refresh(true)
}
