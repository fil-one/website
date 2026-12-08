---
title: "Putting Object Storage Next to GPUs: Fil One for Neoclouds"
description: "Fil One puts S3-compatible object storage inside your data center, or in a qualified facility in your city."
date: "2026-10-05T23:02:37.000Z"
author: "Fil One Team"
tags: ["Company"]
image: "/blog/putting-object-storage-next-to-gpus-fil-one-for-neoclouds/cover.jpg"
imageAlt: "The image shows a large storage rack filled with rows of hard drives in a clean, brightly lit server room. Black cables run down the rack’s left side, and warm lights glow above the drives. The room has pale walls and a tiled floor."
hubspotId: "223686670241"
---

Neoclouds have built the compute that AI teams want. GPU capacity is the product, and that's where the engineering time belongs. But every training run, fine-tune and inference job leaves data behind: checkpoints, datasets, logs and backups. Most of that data ends up in one of two places, and neither one earns the neocloud anything.

## Your hot tier is holding cold data

Neocloud storage is built for speed. WEKA, VAST and local NVMe keep GPUs fed during a run, and they're priced for it, often $15–20 per TB. But a growing share of what sits there hasn't been read in weeks. Finished checkpoints, last month's datasets and completed jobs sit on the most expensive storage in the building, because there's no cheaper tier nearby to move them to.

So customers move the data out. It goes to AWS, Google Cloud, Backblaze or Wasabi, usually in another region. Each time that happens, the storage revenue leaves with it. And when the customer needs that data back for the next job, they pay egress to bring it in.

Every dataset that leaves the building is a storage line on someone else's invoice.

## Our racks, your building

Fil One puts S3-compatible object storage inside your data center, or in a qualified facility in your city. We fund the hardware, rack it and run it. You sell it to your customers under your own brand.

Because the storage is on a cross-connect in the same building, access takes under a millisecond. Storage in another region typically takes 10–20 milliseconds over the public internet. Customers can move data off the fast tier between jobs, park it for a fraction of the price, and pull it back when the next run starts.

In the current hardware market Data Center providers are paying record-setting prices for storage hardware as well as endure long lead times. Fil One forward deploys: the hardware goes next to your compute, so your customers' data doesn’t have to travel. No procurement required, no capex, minimal lead times.

## What Fil One is today

Fil One is S3-compatible object storage with one flat price: $5.99 per TB per month, $0 egress on paid plans (subject to fair use), and no API request or retrieval charges. It's live today, with GA regions available in Europe and the US.

- **Standard S3, in and out.** Existing SDKs, the AWS CLI, Terraform and rclone work as they are. Moving over means changing an endpoint URL, not rewriting code. There's no proprietary object format and no exit fee, so leaving costs nothing.
- **A compatibility suite you can run yourself.** We publish the open-source S3 test suite we measure ourselves against, so you can point it at Fil One and see which operations pass.
- **Controls compliance teams ask for.** Object Lock (WORM) with GOVERNANCE and COMPLIANCE retention modes, full object version history, encryption at rest (AES-256, SSE-S3), TLS on every request, and audit logging in beta.
- **Access built for many tenants.** Least-privilege IAM, per-tenant API keys, passkey-first sign-in and strong-factor MFA.

## The egress meter goes to zero

AI workloads read the same data over and over: every epoch, checkpoint restore and rehydration. With a remote bucket, that repetition is what drives up the bill. Reading back 100 TB a month at AWS public list egress pricing costs around $8,000 a month, or close to $93,000 a year, before any storage is billed.

On a cross-connect inside your own building, that data never touches the internet, so there's no egress meter. The same 100 TB becomes a line on your invoice instead of a cost on someone else's.

### You price it and sell it

We charge you one wholesale rate per terabyte, with no egress or retrieval component. You set the retail price your customers see and keep the difference.

The storage is built to be resold:

- **White label, end to end.** Your brand on the console, the docs and the S3 endpoint.
- **Multi-tenant from day one.** Per-tenant keys and access controls keep each customer's data separate.
- **A partner API.** Set up tenants and buckets from your own platform.
- **Metering that feeds your billing.** Per-bucket usage exports into the systems you already run.

There's nothing to buy, no storage team to hire, and no drive lead times to wait on. You go live in weeks, not years.

“Neoclouds shouldn't have to become storage companies to keep their customers' data. That's our job. We bring the hardware and the expertise, and they keep the name, the relationship and the margin.”

### We're expanding now

Fil One is extending its network into new regions, starting where GPU capacity is growing and good storage options are hard to find.

### Start with one workload

We don't need a long procurement cycle. Pick the workload that costs you the most today, such as checkpoint sprawl, dataset reloads, or a backup target you're overpaying for.

1. **Pick the workload.** One cluster, one bucket pattern, agreed success metrics.
2. **Test on a live endpoint.** We set up a tenant on our nearest site, and you measure throughput and egress saved.
3. **Go live locally.** If the numbers hold, we install storage in your building, typically within about 30 days.
4. **Start earning.** Sell it under your brand. Storage revenue that used to leave now shows up on your invoice.

**Talk to an engineer:** [filone.com/host](/host)
