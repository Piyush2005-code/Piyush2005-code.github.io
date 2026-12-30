---
title: A wing for flying slowly
date: 2026-12-30
summary: Short runways need slow aircraft, and slow aircraft need a lot of lift. How a slotted wing with propellers reached a lift coefficient of 8.1 in simulation.
tags: Aerodynamics, CFD, CAD
cover: /blog/wing.webp
coverAlt: CAD model of a wing with six propellers along its leading edge and an upturned tip
---

An aircraft that can use a very short runway has to stay in the air at very low speed. That was the challenge behind our wing for Inter IIT Tech Meet 14.0: find a high-lift design with a lift coefficient above 5, model it completely, and show by simulation that it works.

## What the number means

Lift depends on air density, speed, wing area and one number that describes the shape and its angle, the lift coefficient *C*<sub>L</sub>:

<pre><code>L = ½ · ρ · V² · S · C<sub>L</sub></code></pre>

In level flight, lift equals weight. If weight, area and air stay the same, the slowest possible speed falls with the square root of the maximum lift coefficient.

A plain wing section manages about 1.5 before it stalls. Our design reached 8.1258. Taking the ratio, √(8.1258 / 1.5) is about 2.3, so the same aircraft could fly at roughly 43% of the speed.

## Why a plain wing gives up

Tilt a wing further and it lifts more, up to a point. The air over the top has to slow down again on its way to the trailing edge, against rising pressure. If it runs out of energy it leaves the surface, and the lift collapses. That is a stall.

High-lift design is mostly the art of delaying that moment while bending the flow as far down as possible.

## Gaps that help

![Pressure around the wing section: a slat at the nose, the main element, and three flap elements curving down behind it](/pressure-contours.png)

This is the section in the simulation. It is five separate pieces: a slat at the nose, the main element, and three flaps that curve steeply down behind it. Red is high pressure and green is low, so the wing is being pushed from below and pulled from above.

The gaps matter as much as the pieces. Each one lets the next element start with a fresh, thin layer of air instead of inheriting the tired one from the piece in front. The flow can then follow a curve that would make a single solid wing stall.

## Borrowing speed from the propellers

The rest of the lift comes from where the propellers sit. They run along the span, so much of the wing works in air that has already been accelerated. The wing feels a faster flow than the aircraft's own speed would give it.

This is why a coefficient above 8 needs careful reading. It is calculated from the aircraft's speed, while part of the wing sees the faster propeller stream. The result belongs to the wing and propellers together, under the thrust we modelled, and not to the bare shape.

## From drawing to simulation

![Dimensioned drawing of the wing from the front, side and top, with an isometric view](/wing-drawing.png)

We surveyed existing high-lift configurations first, then built the full assembly in CAD and ran it through ANSYS Fluent, changing the geometry and simulating again.

A simulation is still a prediction. Flow close to stall is among the hardest things for these solvers to get right, so the natural next step for a wing like this is a model in a wind tunnel.
