---
title: One machine, seven shapes
date: 2026-12-30
summary: The model on my home page turns from a quadcopter into a trophy, a GPU, a robotic arm and more as you scroll. Here is how a few thousand parts know where to go.
tags: Graphics, three.js, WebGL
cover: /blog/gpu-to-arm.webp
coverAlt: A GPU halfway through turning into an orange robotic arm, with loose panels, rings and bolts in the air
---

Scroll down [my home page](/) and the quadcopter at the top comes apart. Its pieces fold over, cross the screen and lock together as a trophy. The trophy becomes a GPU, the GPU becomes a robotic arm, and so on through seven models until the quadcopter returns and lands at the bottom.

Fading one model out and another in would have been far easier. It would also look like two pictures. For it to feel like one machine, every part that leaves one shape has to arrive somewhere in the next.

## Deciding who becomes what

The change from GPU to robotic arm involves 2,142 parts across the two models, and the two models never have the same number. So the first job is pairing them up.

Pairing at random looks like static. Bolts swell into panels, panels shrink into bolts, and everything crosses everything else. Two rules fix most of it:

1. **Large goes with large.** Parts are sorted by size and cut into fourteen groups, so a cooling fin becomes something of roughly its own weight.
2. **Neighbours stay neighbours.** Inside each group, parts are ordered along a Morton curve, which visits 3D space so that points close together on the curve are usually close together in the room.

The Morton order is only a few lines. Each coordinate is squeezed into five bits, and the bits are interleaved:

```js
let m = 0;
for (let b = 4; b >= 0; b -= 1) {
  cells.forEach((n) => { m = m * 2 + ((n >> b) & 1); });
}
```

Sort both models by that number, walk down the two lists together, and a sheet of parts travels as a sheet. When one list is longer, the extra parts fold into a neighbour or unfold out of one.

## Hiding the swap

A fan blade can't really become a gripper finger, because the meshes have nothing in common. What they do have is a bounding box.

During its journey each part is stretched so that its box takes on the proportions of its partner's box. Halfway across, the two boxes match exactly. At that instant the old part disappears and the new one takes its place, at the same position, size and angle. Small parts are also tumbling in quarter turns, so there is little chance of catching the moment.

![The trophy opening up while the cooling fins of the GPU form around it](/blog/trophy-to-gpu.webp)

## Letting the GPU do the moving

Updating thousands of objects from JavaScript on every frame would make scrolling stutter. Instead, all the parts that share a material are merged into one mesh, and each vertex carries the number of the part it belongs to.

The boxes, joints and pairings are stored in textures. The vertex shader looks up its own part, looks up the partner, and works out where it should be. From JavaScript's side, a whole transformation is one number between 0 and 1.

## Scroll position is the clock

That number comes straight from the scroll position. Nothing is triggered and nothing plays on a timer, so stopping halfway leaves the machine in pieces in mid-air, and scrolling back up runs the change in reverse.

It also keeps the code simple. There are no animation states to get out of step, only a function that takes a scroll position and returns a machine.
