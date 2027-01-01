export const style = `
:host{display:block;box-sizing:border-box;position:absolute;inset:0;isolation:isolate;line-height:1.35;-webkit-tap-highlight-color:transparent;letter-spacing:normal;text-align:left;color:var(--ink);font-family:inherit;container-type:inline-size}
*,*::after,*::before{box-sizing:border-box}
.scroll{display:flex;align-items:safe center;justify-content:var(--placement);width:100%;height:100%;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#8887 transparent;padding:clamp(12px,4cqw,60px);background:rgb(4 11 22 / var(--shade))}
.panel{display:flex;flex-direction:column;width:min(100%,var(--width));flex-shrink:0;padding:clamp(16px,5cqw,28px);border-radius:var(--radius);gap:var(--gap);background:var(--base);box-shadow:0 20px 46px #0004,inset 0 0 0 1px #aaa3;overflow-wrap:anywhere}
button,input,output{font:inherit;color:inherit}
button{background:none;padding:0;border:0;border-radius:0}
button,input{cursor:pointer}
.item{display:flex;align-items:center;position:relative;gap:11px;margin:0;min-width:0;text-decoration:none;white-space:pre-line;width:100%;font-size:15px;line-height:1.38;text-align:left}
.item>span{min-width:0;flex:1}
.item svg{flex:none;display:block}
.item.button,.item.switch,.range{min-height:46px;border:none;border-radius:min(15px,calc(var(--radius) * .55));font-weight:700;padding:12px 15px;background:var(--tint)}
.panel:not(.edit) button:not(:disabled):hover{box-shadow:inset 0 0 0 2px currentColor}
button:active{transform:translateY(1px)}
button:disabled{opacity:.55}
button:focus-visible,input:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.button.primary{color:var(--on);background:var(--accent)}
.button.quiet{background:none}
.title{font-size:clamp(26px,7cqw,35px);line-height:1.13;font-weight:800;letter-spacing:-.035em}
.title svg{width:1em;height:1em}
.text{opacity:.91;font-size:14px;font-weight:400;line-height:1.55;padding:0 0 6px}
.badge{font-weight:800;font-size:11px;text-transform:uppercase;letter-spacing:.115em;color:var(--badge)}
.badge svg{width:17px;height:17px}
.divider{display:block;min-height:2px;background:var(--tint);border:none}
.switch b{width:37px;height:22px;border-radius:24px;padding:3px;background:var(--tint);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 42%,transparent)}
.switch b:after{content:'';display:block;width:16px;height:16px;border-radius:100%;background:var(--ink)}
.switch[aria-checked=true] b{background:var(--accent)}
.switch[aria-checked=true] b:after{transform:translateX(15px);background:var(--on)}
.range{display:grid;grid-template-columns:auto 1fr auto;gap:5px 10px;cursor:pointer}
.range output{grid-column:3;font-size:13px;font-variant-numeric:tabular-nums}
.range span{grid-column:2}
.range input{grid-column:1/-1;width:100%;margin:0;height:22px;min-width:0;accent-color:var(--badge)}
.edit .item{cursor:pointer}
.edit .item:hover{outline:1px dashed var(--ink);outline-offset:3px}
.edit .divider{height:14px;background:linear-gradient(transparent 6px,var(--tint) 6px 8px,transparent 8px)}
.edit [data-selected]{outline:2px solid var(--badge);outline-offset:3px}
.edit [data-selected]:after{content:'';position:absolute;right:-6px;top:-6px;width:7px;height:7px;border-radius:2px;background:var(--badge)}
@container (max-width:300px){.scroll{padding:8px}.panel{padding:14px}.item{gap:7px}.item.button,.item.switch,.range{padding:10px}.title{font-size:23px}}
@media (forced-colors:active){.item.button,.item.switch,.range{border:1px solid ButtonText}.switch b:after{background:ButtonText}}
`
