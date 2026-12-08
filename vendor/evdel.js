(function(){
function go(){
var l=document.querySelectorAll("input.ev-in");
Array.prototype.forEach.call(l,function(el,i){
if(el.parentNode.classList&&el.parentNode.classList.contains("evw"))return;
var w=document.createElement("div");w.className="evw";w.style.cssText="display:flex;gap:6px;align-items:center;min-width:0";
el.parentNode.insertBefore(w,el);w.appendChild(el);el.style.cssText+=";flex:1;min-width:0";
var b=document.createElement("button");b.type="button";b.textContent="حذف";b.title="حذف الصورة "+(i+1);
b.style.cssText="flex:none;padding:6px 10px;border:1px solid #c0392b;background:#fff;color:#c0392b;border-radius:6px;font:inherit;font-size:.85rem;cursor:pointer";
b.onclick=function(){el.value="";el.dispatchEvent(new Event("change",{bubbles:true}))};
w.appendChild(b)})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();
})();
