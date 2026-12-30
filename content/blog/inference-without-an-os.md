---
title: Running a neural network without an operating system
date: 2026-12-30
summary: What is left when you remove Linux from an ARM64 board and keep only what a model needs. Notes from building a unikernel that fits in 256 KB.
tags: Operating systems, ARM64, ML inference
cover: /blog/accelerator.webp
coverAlt: Exploded view of an accelerator module, with its heat spreader, dies and board separated into layers
---

An operating system is built to share a machine between programs that don't trust each other. A small board that runs one model, over and over, has one program and nobody to share with. It still pays for the sharing.

My [ARM64 unikernel](https://github.com/Piyush2005-code/MiniOS) starts from the other end. The model runtime and the few kernel services it needs are built into one image of less than 256 KB, and the processor boots directly into it.

<figure>
<div class="stacks">
<div><p>On Linux</p><ol><li class="is-model">Model</li><li>Inference runtime</li><li>C library</li><li>System calls</li><li>Scheduler, virtual memory, drivers, file systems</li><li class="is-metal">ARM64 hardware</li></ol></div>
<div><p>As a unikernel</p><ol><li class="is-model">Model</li><li>ONNX runtime with boot, timer and scheduler</li><li class="is-metal">ARM64 hardware</li></ol></div>
</div>
<figcaption>What sits between the model and the hardware in each case.</figcaption>
</figure>

## Getting to the first line of C

With no operating system, nothing has prepared the processor for you. The image starts at exception level 3, the most privileged mode of an ARMv8-A core, and steps down to level 1, where a kernel normally lives. It then sets up the memory management unit, the interrupt controller and the timer.

None of this is specific to machine learning, but the memory setup matters later. Until the MMU is on, data accesses are treated as device memory and go uncached, and matrix code without a cache is painfully slow.

## A scheduler that asks nicely

Desktop schedulers are preemptive. They interrupt a running task whenever its time is up. That is right for a shared machine and wrong for this one, because an interruption in the middle of a convolution spoils the cache and makes the timing hard to predict.

So the scheduler here is cooperative. A task runs until it gives up the processor, and priorities decide who goes next. Switching is cheap because a function call has already saved half the registers. What remains is 104 bytes: ten general registers, the frame pointer, the link register and the stack pointer, at eight bytes each. A switch takes under 8 µs.

The price is trust. One task that never yields would hang the whole system, which is acceptable only because every task is ours.

## No malloc after boot

The ONNX runtime has no dependencies, so it includes its own protobuf parser and more than 40 operators. All tensors live in one 128 MB arena that is reserved at the start.

Allocating from an arena means moving a pointer forward, which takes the same time on every run. Nothing can fragment, and nothing can fail halfway through an inference for lack of memory. If a model doesn't fit, you find out when it loads.

## Where the time goes

Most of the work in a vision model is convolution and matrix multiplication. Those kernels are written with NEON instructions, which process several values at once, and arranged so that data arrives in cache-sized blocks. The hardware timer measures them at microsecond level.

| Measurement | Result |
| --- | --- |
| Image size | under 256 KB |
| Context switch | under 8 µs |
| Inference latency, Cortex-A53 on QEMU | about 269 µs |

One caution about the last row. QEMU emulates the instructions of a Cortex-A53, not its pipeline or caches. That makes the figure useful for comparing versions and baselines in the same setup, but it is not a promise about a physical board.

## When it is worth it

Usually it isn't. You give up drivers, debuggers, networking and every library that expects an operating system. The trade makes sense when a device does one job, the job has a deadline, and an unpredictable delay is worse than a missing feature.
