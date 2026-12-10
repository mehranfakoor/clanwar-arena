// Install helpers: Android/desktop install button + iPhone instructions
(()=>{const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
if(standalone())return;let ev=null;const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const st="position:fixed;bottom:14px;right:14px;z-index:99;background:#16161a;color:#ff6a00;border:1px solid #ff6a00;border-radius:99px;padding:10px 16px;font:inherit;font-weight:700;display:none";
const b=document.createElement("button");b.style.cssText=st;b.textContent="📲 نصب اپ";
const m=document.createElement("div");m.style.cssText="display:none;position:fixed;inset:0;z-index:101;background:#000c;align-items:center;justify-content:center";
m.innerHTML='<div style="background:#16161a;border:1px solid #ff6a00;border-radius:12px;padding:18px;width:min(92vw,360px);color:#f2f2f2;font-family:Tahoma,sans-serif;line-height:2"><h3 style="margin:0;color:#ff6a00">نصب روی آیفون</h3><ol style="padding-right:20px;margin:8px 0"><li>سایت را در <b>Safari</b> باز کنید (نه مرورگر داخل اپ‌ها).</li><li>روی دکمهٔ <b>اشتراک‌گذاری</b> (مربع با فلش رو به بالا) بزنید.</li><li>گزینهٔ <b>Add to Home Screen</b> (افزودن به صفحهٔ اصلی) را انتخاب کنید.</li><li>روی <b>Add</b> بزنید.</li></ol><button id="pc" style="padding:8px 16px">بستن</button></div>';
document.addEventListener("DOMContentLoaded",()=>{document.body.append(b,m);m.querySelector("#pc").onclick=()=>m.style.display="none";
if(ios){b.textContent="📲 نصب روی آیفون";b.style.display="block";b.onclick=()=>m.style.display="flex"}});
addEventListener("beforeinstallprompt",e=>{e.preventDefault();ev=e;b.textContent="📲 نصب اپ";b.style.display="block";b.onclick=async()=>{ev.prompt();await ev.userChoice;ev=null;b.style.display="none"}});
addEventListener("appinstalled",()=>{b.style.display="none"})})();
