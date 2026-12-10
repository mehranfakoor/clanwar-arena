import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const store = getStore("clanwar-arena");
const json = (statusCode, body, headers={}) => ({
  statusCode,
  headers: { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", ...headers },
  body: JSON.stringify(body)
});
const read = async (key, fallback=null) => (await store.get(key,{type:"json"})) ?? fallback;
const write = async (key, value) => store.setJSON(key,value);
const del = async key => store.delete(key);
const hash = (p,s) => crypto.scryptSync(p,s,32).toString("hex");
const safe = s => String(s ?? "").slice(0,200);
const cookie = h => (/(?:^|;\s*)sid=([a-f0-9]+)/.exec(h||"")||[])[1];
async function currentUser(event) {
  const token=cookie(event.headers.cookie);
  if(!token) return null;
  const username=await read("session:"+token);
  return username ? await read("user:"+username) : null;
}
async function isMember(uid,cid) {
  if(!uid||!cid) return false;
  return !!(await read("doc:members/"+cid+"_"+uid));
}
async function isLeader(uid,cid) {
  if(!uid||!cid) return false;
  const m=await read("doc:members/"+cid+"_"+uid);
  return !!m && m.role==="Leader";
}
async function clanForTag(tag) {
  const rows=await listDocs("clans");
  return rows.find(x=>x.data?.tag===tag || x.id===tag)?.data || null;
}
async function listDocs(collection) {
  const listed=await store.list({prefix:"doc:"+collection+"/"});
  const out=[];
  for(const item of listed.blobs||[]) {
    const key=item.key;
    const data=await read(key);
    if(data!==null) out.push({id:key.slice(("doc:"+collection+"/").length),data});
  }
  return out;
}
async function canRead(me,p) {
  const [c,id]=p.split("/");
  if(!c||!id) return false;
  if(["clans","wars","ratings","site"].includes(c)) return true;
  if(c==="members") return !!me;
  if(!me) return false;
  if(c==="notes") { const d=await read("doc:"+p); return !!d && d.to===me.id; }
  if(c==="chat") { const d=await read("doc:"+p); return !!d && (me.owner || await isMember(me.id,d.cid)); }
  if(c==="joinreqs") {
    const d=await read("doc:"+p); if(!d) return false;
    return me.owner || d.uid===me.id || await isLeader(me.id,d.cid);
  }
  if(c==="complaints") { const d=await read("doc:"+p); return !!d && (!!me.owner || d.uid===me.id); }
  if(c==="cstatus" || c==="logs") {
    if(me.owner) return true;
    const d=await read("doc:"+p);
    return !!d && !!(d.cid && await isMember(me.id,d.cid));
  }
  return !!me.owner;
}
async function canWrite(me,p,oldData,newData,method="PUT") {
  if(!me) return false;
  if(me.owner) return true;
  const [c,id]=p.split("/");
  if(c==="clans") {
    if(!oldData) return newData?.uid===me.id && !!newData?.tag;
    return oldData.uid===me.id;
  }
  if(c==="members") {
    const cid=newData?.cid||oldData?.cid;
    // Allow a clan creator to create the initial Leader membership record.
    if(method==="PUT" && !oldData && newData?.uid===me.id && newData?.role==="Leader") {
      const clan=await read("doc:clans/"+cid);
      if(clan?.uid===me.id) return true;
    }
    return !!cid && (await isLeader(me.id,cid)) && (newData?.uid!==me.id || newData?.role==="Leader");
  }
  if(c==="joinreqs") {
    if(!oldData) return newData?.uid===me.id && !!newData?.cid;
    return await isLeader(me.id,oldData.cid);
  }
  if(c==="chat") {
    const cid=newData?.cid||oldData?.cid;
    if(!cid || !(await isMember(me.id,cid))) return false;
    // Members may post only as themselves; only the clan leader may delete messages.
    if(method==="DELETE") return await isLeader(me.id,cid);
    return !!newData?.uid && newData.uid===me.id;
  }
  if(c==="notes") return oldData ? oldData.to===me.id : !!newData?.to;
  if(c==="complaints") return id===me.id && (!oldData || oldData.uid===me.id);
  if(c==="ratings") {
    if(oldData) return false;
    const w=await read("doc:wars/"+newData?.wid);
    return !!w && w.status==="پایان‌یافته" && [w.rostera||[],w.rosterb||[]].flat().some(x=>x.uid===me.id);
  }
  if(c==="wars") {
    if(!oldData) return false;
    const a=await clanForTag(oldData.a), b=await clanForTag(oldData.b);
    return !!(a?.uid===me.id || b?.uid===me.id);
  }
  if(c==="site" || c==="cstatus" || c==="logs") return false;
  return false;
}
export const handler = async (event) => {
 try {
  const method=event.httpMethod||"GET";
  const url=new URL(event.rawUrl||("https://netlify.local"+event.path));
  const action=(url.pathname.split("/").pop()||"");
  const me=await currentUser(event);
  let body={};
  if(event.body) { try { body=JSON.parse(event.body); } catch { return json(400,{error:"درخواست نامعتبر"}); } }

  if(action==="register" || action==="login") {
    const username=String(body.username||"").trim().slice(0,30), password=String(body.password||"");
    if(!username || password.length<6) return json(400,{error:"نام کاربری و رمز (حداقل ۶ کاراکتر) لازم است"});
    let user=await read("user:"+username);
    if(action==="register") {
      if(user) return json(409,{error:"این نام کاربری قبلاً گرفته شده"});
      const salt=crypto.randomBytes(16).toString("hex");
      user={id:"u"+crypto.randomBytes(8).toString("hex"),name:username,salt,h:hash(password,salt),owner:!!(process.env.ADMIN_USER && process.env.ADMIN_PASS && username===process.env.ADMIN_USER && password===process.env.ADMIN_PASS)};
      await write("user:"+username,user);
    } else if(!user || hash(password,user.salt)!==user.h) return json(401,{error:"نام کاربری یا رمز اشتباه است"});
    const token=crypto.randomBytes(24).toString("hex");
    await write("session:"+token,username);
    return json(200,{ok:1},{"set-cookie":`sid=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`});
  }
  if(action==="me") return me ? json(200,{id:me.id,name:me.name,owner:!!me.owner}) : json(401,{});
  if(action==="logout") {
    const token=cookie(event.headers.cookie); if(token) await del("session:"+token);
    return json(200,{},{"set-cookie":"sid=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"});
  }
  if(action==="backup") {
    if(!me?.owner) return json(403,{error:"فقط مالک"});
    const listed=await store.list({prefix:"doc:"}), docs={};
    for(const x of listed.blobs||[]) docs[x.key.slice(4)]=await read(x.key);
    return json(200,{docs});
  }
  if(action==="restore" && method==="POST") {
    if(!me?.owner) return json(403,{error:"فقط مالک"});
    for(const [p,v] of Object.entries(body.docs||{})) await write("doc:"+p,v);
    return json(200,{ok:1});
  }
  const p=url.searchParams.get("p")||"";
  if(action==="col") {
    const c=p;
    if(!/^[a-z]+$/.test(c)) return json(400,{error:"مسیر نامعتبر"});
    const rows=await listDocs(c), docs=[];
    for(const row of rows) if(await canRead(me,c+"/"+row.id)) docs.push(row);
    return json(200,{docs});
  }
  if(action==="doc") {
    if(!/^[a-z]+\/[^/]{1,180}$/.test(p)) return json(400,{error:"مسیر نامعتبر"});
    const key="doc:"+p, old=await read(key);
    if(method==="GET") return await canRead(me,p) ? json(200,{data:old}) : json(403,{error:"دسترسی ندارید"});
    if(method==="DELETE") {
      if(!await canWrite(me,p,old,old,"DELETE")) return json(403,{error:"دسترسی ندارید"});
      await del(key); return json(200,{ok:1});
    }
    if(method==="PUT") {
      const data=body.data;
      if(!data || typeof data!=="object" || Array.isArray(data)) return json(400,{error:"داده نامعتبر"});
      const next=body.merge && old ? {...old,...data} : data;
      if(!await canWrite(me,p,old,next,"PUT")) return json(403,{error:"دسترسی ندارید"});
      if(p.startsWith("clans/")) {
        const rows=await listDocs("clans");
        if(rows.some(x=>x.id!==p.slice(6) && String(x.data?.tag||"").toLowerCase()===String(next.tag||"").toLowerCase()))
          return json(409,{error:"این تگ قبلاً ثبت شده است"});
      }
      if(p.startsWith("members/") && next.role==="Leader" && old?.role!=="Leader" && !me.owner)
        return json(403,{error:"انتقال رهبری فقط از مسیر مجاز انجام شود"});
      await write(key,next); return json(200,{ok:1});
    }
  }
  return json(404,{error:"مسیر نامعتبر"});
 } catch(e) {
  console.error("ClanWar API error",e);
  return json(500,{error:"خطای سرور؛ دوباره تلاش کنید"});
 }
};
