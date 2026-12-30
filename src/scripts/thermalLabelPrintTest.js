import { formats, gauge, exactPDF, diagnose } from '../tools/thermal-label-print-test/engine.js';
(() => {
'use strict';
// Only action names are sent through the site's existing lazy GA integration.
function track(action) {
 const gtag=window.gtag;
 if(typeof gtag==='function') gtag('event','thermal_label_tool_action',{action});
}
const pageRule=document.createElement('style');pageRule.id='pageRule';document.head.appendChild(pageRule);
let selected='inch';const $=id=>document.getElementById(id);
function render(){
 const f=formats[selected];document.documentElement.style.setProperty('--label-w',f.w+'mm');document.documentElement.style.setProperty('--label-h',f.h+'mm');
 $('pageRule').textContent='@page { size: '+f.w+'mm '+f.h+'mm; margin: 0; }';
 $('paperSetting').textContent=f.label;$('previewBadge').textContent=f.badge;
 $('previewPaper').innerHTML=gauge(f);$('printSheet').innerHTML=gauge(f);
 // Unique IDs for the print and preview axes.
 $('previewPaper').querySelector('#horizontalGauge').id='previewHorizontalGauge';
 $('previewPaper').querySelector('#verticalGauge').id='previewVerticalGauge';
}
function download(contents,type,name){
 const url=URL.createObjectURL(new Blob([contents],{type}));const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function show(kind,title,body){
 const out=$('result');out.className='result'+(kind?' '+kind:'');out.textContent='';const strong=document.createElement('strong');strong.textContent=title;out.append(strong,document.createTextNode(body));
}
document.querySelectorAll('input[name=size]').forEach(input=>input.addEventListener('change',e=>{if(e.target.checked){selected=e.target.value;render();}}));
$('printBtn').addEventListener('click',()=>{track('print');window.print();});
$('downloadBtn').addEventListener('click',()=>{const f=formats[selected];track('pdf');download(exactPDF(f),'application/pdf','thermal-print-test-'+f.name+'.pdf');});
$('svgBtn').addEventListener('click',()=>{const f=formats[selected];track('svg');download(gauge(f),'image/svg+xml;charset=utf-8','thermal-print-test-'+f.name+'.svg');});
function readValue(el){if(el.validity.badInput)return {bad:true};if(el.value.trim()==='')return {value:null};const v=Number(el.value);return Number.isFinite(v)&&v>=1&&v<=200?{value:v}:{bad:true};}
$('measureForm').addEventListener('submit',e=>{
 e.preventDefault();const w=readValue($('widthM')),h=readValue($('heightM'));
 if(w.bad||h.bad){show('error','Check your measurements','Use a number between 1 and 200 mm for each measured axis.');return;}
 if(w.value===null&&h.value===null){show('','Ready to check','Enter one or both physical measurements after you print.');return;}
 track('diagnose');
 const {kind,title,body}=diagnose(w.value,h.value);show(kind,title,body);
});
$('measureForm').addEventListener('reset',()=>show('','Ready to check','Enter one or both physical measurements after you print.'));
render();
})();
