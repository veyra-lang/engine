# Component notices

[MITNC-1.0](LICENSE) covers the original work in this repository. Bundled libraries and fonts keep their original terms.

- The renderer, game rules, scenes and character geometry are part of this project. The integrated [compiler](vendor/veyra/) and host modules come from [Veyra](https://github.com/veyra-lang/veyra) and [Labs](https://github.com/veyra-lang/labs). See the [compiler license](vendor/veyra/LICENSE), [Unicode data notice](vendor/veyra/compiler/UNICODE-LICENSE.txt) and [exact input hashes](vendor/veyra.lock.json).
- [fflate](https://github.com/101arrowz/fflate) provides compression and ZIP support. Builds include its MIT notice where it is bundled.
- [Manrope](https://fontsource.org/fonts/manrope) is distributed under the SIL Open Font License. Fontsource supplies the files. The [site notice](https://veyra-lang.github.io/engine/assets/Manrope.txt) and the self-contained games include the license.
- The [lockfile](package-lock.json) records the exact development dependencies. The build uses esbuild, Marked, es-module-lexer, resvg and TypeScript. Browser and export checks use Playwright, axe-core, ws and the Khronos glTF validator.
- Platform SDKs, store clients, signing identities, art software and third-party game editors are separate tools. Their use is optional for building the website.
