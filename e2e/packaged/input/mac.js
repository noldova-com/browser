/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Sends the steps it gets to the system as a mouse and a keyboard do, and says which app is in front.
ObjC.import("CoreGraphics"); ObjC.import("AppKit");
const CODES = { a:0,s:1,d:2,f:3,h:4,g:5,z:6,x:7,c:8,v:9,b:11,q:12,w:13,e:14,r:15,y:16,t:17,1:18,2:19,3:20,4:21,6:22,5:23,equal:24,9:25,7:26,8:28,0:29,o:31,u:32,i:34,p:35,enter:36,l:37,j:38,k:40,n:45,m:46,".":47,"/":44,":":41,"-":27,escape:53, bracket:33 };
function key(code, flags) { for (const down of [true, false]) { const e = $.CGEventCreateKeyboardEvent($(), code, down); $.CGEventSetFlags(e, down ? flags : 0); $.CGEventPost(0, e); delay(0.02); } }
function run([steps]) {
  const out = [];
  let isHeld = false;
  globalThis.at = $.CGEventGetLocation($.CGEventCreate($()));
  for (const step of steps.split(" ")) {
    console.log(`step ${step}`);
    const [kind, a, b] = step.split(",");
    if (kind === "move" || kind === "down" || kind === "up") {
      if (kind === "move") globalThis.at = $.CGPointMake(Number(a), Number(b));
      const e = $.CGEventCreateMouseEvent($(), kind === "down" ? 1 : kind === "up" ? 2 : isHeld ? 6 : 5, globalThis.at, 0);
      $.CGEventSetFlags(e, 0); $.CGEventSetIntegerValueField(e, 1, kind === "move" && !isHeld ? 0 : 1); $.CGEventPost(0, e);
      if (kind !== "move") isHeld = kind === "down";
    }
    if (kind === "text") for (const c of a) key(CODES[c], c === ":" ? 0x20000 : 0);
    if (kind === "key") key(CODES[a], (b.includes("m") ? 0x100000 : 0) | (b.includes("s") ? 0x20000 : 0) | (b.includes("a") ? 0x80000 : 0));
    if (kind === "front") out.push(ObjC.unwrap($.NSWorkspace.sharedWorkspace.frontmostApplication.localizedName));
    delay(0.05);
  }
  return out.join("\n");
}
