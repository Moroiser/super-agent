import test from "node:test";
import assert from "node:assert/strict";
import { swipeDirection } from "../src/lib/gallery-swipe.js";
const start = {x:180,y:240,at:1000};
test("left and right finger swipes navigate slides",()=>{
 assert.equal(swipeDirection(start,{x:110,y:245,at:1200}),1);
 assert.equal(swipeDirection(start,{x:270,y:242,at:1100}),-1);
});
test("vertical, small, slow and incomplete gestures do not change slides",()=>{
 assert.equal(swipeDirection(start,{x:125,y:400,at:1100}),0);
 assert.equal(swipeDirection(start,{x:150,y:240,at:1100}),0);
 assert.equal(swipeDirection(start,{x:0,y:239,at:3900}),0);
 assert.equal(swipeDirection(null,{x:0,y:0,at:1100}),0);
});
