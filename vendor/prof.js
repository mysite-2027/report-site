(function(){
if(location.pathname.indexOf("/demo")===0)return;
function go(){
fetch("/api/profile",{credentials:"same-origin"}).then(function(r){return r.ok?r.json():null}).then(function(d){
if(!d||!d.saved)return;
var L=function(t){return String(t||"").split(/\n/).map(function(x){return x.trim()}).filter(Boolean)};
var map=[["subj",L(d.subjects),"pf-subj"],["cls",L(d.grades),"pf-grade"],["sgrade",L(d.grades),"pf-grade"],["sect",L(d.sections),"pf-sect"],["ssect",L(d.sections),"pf-sect"]];
map.forEach(function(m){
var el=document.getElementById(m[0]),a=m[1];if(!el||!a.length)return;
var dl=document.getElementById(el.getAttribute("list")||"");
if(!dl){dl=document.createElement("datalist");dl.id=m[2]+"-"+m[0];document.body.appendChild(dl);el.setAttribute("list",dl.id)}
a.forEach(function(v){var o=document.createElement("option");o.value=v;dl.appendChild(o)});
if(!el.getAttribute("placeholder")||el.getAttribute("placeholder").indexOf("اختر")<0)el.setAttribute("placeholder","اختر من قائمتك أو اكتب");
if(a.length===1&&!el.value.trim()){el.value=a[0];el.dispatchEvent(new Event("input",{bubbles:true}))}
});
}).catch(function(){});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();
})();
