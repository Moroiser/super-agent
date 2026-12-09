import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import sharp from "sharp";
import {openDatabase} from "../src/database.js";
import {createApp} from "../src/app.js";
import {createCore} from "../src/core.js";

test("co-hosted profiles share verified credentials and keep nicknames, privileges and avatars local",async t=>{
  const root=await mkdtemp(join(tmpdir(),"sa-id-"));
  const home=openDatabase(join(root,"home.sqlite")), main=openDatabase(join(root,"main.sqlite"));
  const servers=[];
  t.after(async()=>{for(const s of servers) await new Promise(r=>s.close(r));home.close();main.close();await rm(root,{recursive:true,force:true});});
  async function site(db,authority){
    const app=createApp(db,{mediaRoot:join(root,authority?"media-public":"media-home"),communityOnly:true,testing:true,fieldIds:[],accountAuthority:authority});
    const server=app.listen(0,"127.0.0.1");servers.push(server);await new Promise(r=>server.once("listening",r));
    return async(path,method="GET",body,token)=>{
      const form=body instanceof FormData;
      const response=await fetch("http://127.0.0.1:"+server.address().port+"/api/v2/"+path,{method,headers:{...(!form?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},body:form?body:JSON.stringify(body)});
      return {status:response.status,...await response.json()};
    };
  }
  const a=await site(home,null), b=await site(main,createCore(home));
  const creds={username:"playerOne",password:"test-password-123"};
  assert.equal((await b("register","POST",creds)).status,201);
  const h=await a("login","POST",creds), p=await b("login","POST",creds);
  assert.ok(h.token && p.token);
  const uid=db=>db.prepare("SELECT account_key FROM people WHERE username=?").pluck().get(creds.username);
  assert.equal(uid(home),uid(main));assert.match(uid(home),/^[a-f0-9]{32}$/);
  assert.ok(!JSON.stringify(p).includes(uid(home)));
  assert.equal((await b("verify","GET",undefined,h.token)).status,401);
  assert.equal((await b("me/profile","PUT",{username:"游戏玩家"},p.token)).status,200);
  assert.equal((await a("verify","GET",undefined,h.token)).user.username,"playerOne");
  const form=new FormData();
  form.append("media",new Blob([await sharp({create:{width:5,height:5,channels:3,background:"red"}}).png().toBuffer()],{type:"image/png"}),"avatar.png");
  assert.equal((await b("me/avatar","PUT",form,p.token)).status,200);
  const found=await b("members/search?q="+encodeURIComponent("玩家"));assert.equal(found.data[0].username,"游戏玩家");assert.ok(found.data[0].avatar);
  assert.equal((await a("members/search?q="+encodeURIComponent("玩家"))).data.length,0);
  assert.equal((await b("login","POST",creds)).status,200);
  assert.equal((await a("me/password","PUT",{current_password:creds.password,new_password:"updated-password-123"},h.token)).status,200);
  assert.equal((await b("verify","GET",undefined,p.token)).status,401);
  assert.equal((await b("login","POST",creds)).status,401);
});
