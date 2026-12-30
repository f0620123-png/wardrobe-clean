import React,{useState} from "react";
import {cutout} from "../lib/cutout";

export function RemoveBackground({source,onApply,disabled}) {
  const [strength,setStrength]=useState(40);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function apply(){
    setBusy(true);
    setError("");
    try { await onApply(await cutout(await source(),strength)); }
    catch(e){setError(e.message || "無法讀取照片");}
    finally {setBusy(false);}
  }
  return <fieldset className="studio" disabled={disabled || busy}>
    <legend>本機去背</legend>
    <p>適合素色背景，請讓衣物離開四角。若邊緣被擦掉，降低強度再試。</p>
    <label>強度 {strength}<input type="range" min="1" max="140" value={strength} onChange={e=>setStrength(+e.target.value)}/></label>
    <button onClick={apply}>{busy?"處理中…":"去背並裁邊"}</button>
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}

// Center, width and height in the mannequin's 300 × 520 coordinate system.
const layout={
  洋裝:[150,260,175,350],內著:[150,163,122,141],內搭:[150,163,122,141],下著:[150,345,115,266],
  上衣:[150,167,160,154],外套:[150,181,186,188],鞋子:[150,480,120,60],
  帽子:[150,34,90,55],飾品:[150,119,56,58],配件:[150,225,108,40],包包:[224,248,88,115]
};
export function Studio({items}){
  const [active,setActive]=useState(null);
  const [positions,setPositions]=useState(()=>{
    try {return JSON.parse(localStorage.getItem("wg_fit")) || {};}
    catch {return {};}
  });
  const [temporary,setTemporary]=useState(false);
  const selected=items.find(i=>i.id===active)||items[0];
  const layers=[...items].sort((a,b)=>Object.keys(layout).indexOf(a.category)-Object.keys(layout).indexOf(b.category));
  const pos=i=>({x:0,y:0,width:100,height:100,...positions[i.id]});
  function change(patch){
    const next={...positions,[selected.id]:patch};
    setPositions(next);
    try {localStorage.setItem("wg_fit",JSON.stringify(next));setTemporary(false);}
    catch {setTemporary(true);}
  }
  return <section className="studio">
    <strong>人偶試穿</strong>
    <p>點選單品調整位置與比例。照片有底色時，可到衣櫥編輯單品去背。</p>
    <svg viewBox="0 0 300 520" role="img" aria-label="目前搭配的人偶預覽">
      <ellipse cx="150" cy="498" rx="92" ry="9" fill="#ded7ce"/>
      <g fill="#c4b6a7" stroke="#a69787" strokeWidth="1.5">
        <path d="M135 70 L135 86 Q90 95 86 111 L62 247 Q58 286 76 266 L102 149 L112 201 Q94 245 102 290 L119 465 L105 489 Q104 498 133 494 L148 280 H152 L167 494 Q196 498 195 489 L181 465 L198 290 Q206 245 188 201 L198 149 L224 266 Q242 286 238 247 L214 111 Q210 95 165 86 L165 70Z"/>
        <ellipse cx="150" cy="49" rx="29" ry="37"/>
      </g>
      {layers.map(i=>{
        const [cx,cy,w,h]=layout[i.category]||layout.配件;
        const p=pos(i), width=w*p.width/100,height=h*p.height/100;
        return i.image && <image key={i.id} href={i.image} x={cx+p.x-width/2} y={cy+p.y-height/2}
          width={width} height={height} preserveAspectRatio="none" onClick={()=>setActive(i.id)}/>;
      })}
    </svg>
    {items.map(i=><button key={i.id} aria-pressed={selected.id===i.id} onClick={()=>setActive(i.id)}>{i.name}</button>)}
    {Object.entries({x:"左右",y:"上下",width:"寬度",height:"長度"}).map(([key,label],idx)=>
      <label key={key}>{label}<input type="range" min={idx<2?-130:30} max={idx<2?130:200}
        value={pos(selected)[key]} onChange={e=>change({...pos(selected),[key]:+e.target.value})}/></label>)}
    {temporary && <p role="alert">空間不足，調整僅在本次試穿有效。</p>}
    <button onClick={()=>change({})}>重設此件</button>
  </section>;
}
