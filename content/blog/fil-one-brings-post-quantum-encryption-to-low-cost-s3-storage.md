---
title: "Fil One brings post-quantum encryption to low-cost S3 storage"
description: "Post-quantum protection is already live on both S3 regions and reaches every Fil One endpoint in early 2027, at $5.99 per TB per month with $0 egress on paid plans (subject to fair use)."
date: 2026-12-22
author: "Fil One Team"
tags: ["Company"]
image: "/blog/fil-one-brings-post-quantum-encryption-to-low-cost-s3-storage/cover.jpg"
imageAlt: "A quantum computer with stacked metal plates, coils and fine wiring hangs between two glowing white rings, in the aisle of a data center lined with dark server racks and blue lights."
---

**Fil One, S3-compatible object storage with regions in the EU and North America, is bringing post-quantum encryption to every endpoint in early 2027, at $5.99 per TB per month with $0 egress on paid plans (subject to fair use). Post-quantum protection is already live on both S3 regions and on browser connections to the Fil One console, sign-in and website. Client-side encryption, so you can hold your own keys, opens in beta in the first half of 2027. The waitlist is open now.**

**The short version:** the post-quantum protection Amazon S3 offers, at about a quarter of the price, with free egress. Backblaze B2 and Wasabi did not offer it on their S3 storage endpoints when we tested in December 2026.

**Join the client-side encryption [waitlist](/waitlist/client-side-encryption)** · **Start a free trial** at [app.filone.com](https://app.filone.com)

## Why this matters now

Security reviews now ask how storage providers protect data against future quantum attacks. Government timelines are moving up too. [NIST's final transition plan](https://www.nist.gov/news-events/news/2026/10/nist-report-provides-guidelines-transition-post-quantum-cryptography) retires today's public-key encryption after 2030 and bans it after 2035, and on December 3 [NIST said a faster schedule is coming](https://www.nist.gov/node/1924576). In early December, [the NSA told operators of national security systems](https://www.csoonline.com/article/4256210/nsa-urges-immediate-post-quantum-shift-after-ai-labs-report-cryptography-breakthroughs.html) to "immediately accelerate" their move.

[Amazon S3 added post-quantum key exchange in November 2025](https://aws.amazon.com/about-aws/whats-new/2025/11/s3-post-quantum-tls-key-exchange-endpoints), at a list price of $23 per TB per month plus about $90 per TB to move data out. The low-cost providers we tested have not followed. When we tested the S3 endpoints of Backblaze B2, Wasabi, IDrive e2 and Storj in December, none offered it. Fil One offers it on your storage connections at $5.99 per TB, and moving your data out costs nothing.

*"You shouldn't have to give up low-cost S3 storage just to pass a security review. Fil One already offers post-quantum protection on its storage connections that similarly priced providers don't, and it reaches every Fil One endpoint in early 2027. In the first half of 2027, customers who want to hold their own keys can add client-side encryption, without migrating a single bucket." - James Kurz, Fil One Chief Strategy Officer*

## What is "harvest now, decrypt later"?

An attacker records encrypted traffic today and waits. A large enough quantum computer will break the math most connections use to agree on a secret key, and everything recorded opens up. A backup or archive you upload in 2026 may still need to stay private in 2040. Post-quantum encryption in transit stops that recording from ever becoming readable.

## How Fil One protects your data

- **In transit.** Fil One uses hybrid key exchange, which pairs a post-quantum method (ML-KEM-768, NIST's standard) with today's proven method (X25519). An attacker has to break both. It is live today on both S3 regions and on browser connections to the console, sign-in and website, and it reaches every endpoint in early 2027.
- **At rest.** Every stored object is encrypted with AES-256.
- **Request signing.** S3 signatures and presigned URLs already use a method quantum computers are not expected to break. Your access keys need no change.
- **Certificates.** We are moving our certificates to stronger keys now and will adopt post-quantum certificates when certificate authorities offer them.

## Do I need to change anything?

No migration and no re-encryption. Current browsers, recent rclone builds and tools built on current Go or Node.js pick up post-quantum key exchange on their own. Tools that do not support it yet keep working exactly as they do today.

## Check any provider in one command

Some providers turned on post-quantum key exchange for their website and left the storage endpoint untouched. The storage endpoint is where your data moves. This shows which one you are getting (OpenSSL 3.5 or newer):

```bash
openssl s_client -connect s3.us-east-1.filonecontent.com:443 -groups X25519MLKEM768 </dev/null 2>/dev/null | grep "Negotiated TLS1.3 group"
```

A post-quantum endpoint returns one line. A classical one returns nothing. Run it on ours, then swap in your current provider's S3 hostname.

## Hold your own keys with client-side encryption

Some teams must hold their own encryption keys because a regulator, a customer contract or internal policy requires it. Today, Fil One encrypts your data at rest with keys our storage partners manage for you. In the first half of 2027, Fil One opens a beta of built-in client-side encryption.

[**Join the waitlist**](/waitlist/client-side-encryption) to get early access to the beta.

## Why teams switch to Fil One

- **Standard S3.** Point your existing tools at a new endpoint. No new SDK, no proprietary format.
- **One flat price.** $5.99 per TB per month, $0 egress on paid plans (subject to fair use), no API request fees.
- **Your region.** Choose the EU or North America when you create a bucket.
- **Controls auditors accept.** Object Lock and full version history.
- **Leaving costs nothing.** Standard S3 in, standard S3 out, with free egress.

## Timeline

| When | What |
| :- | :- |
| Today | AES-256 at rest on every object. Post-quantum key exchange on both S3 regions and on browser connections to the console, sign-in and website. |
| Early 2027 | Post-quantum key exchange on every Fil One endpoint. |
| By mid-2027 | Client-side encryption beta opens, waitlist first. |
| When certificate authorities offer them | Post-quantum certificates. |

## Frequently asked questions

### Is Fil One post-quantum?

For data in transit, yes: on both S3 regions and on browser connections to the console, sign-in and website. Every remaining endpoint follows in early 2027. Stored objects are encrypted with AES-256.

### How does Fil One compare with other S3 storage on post-quantum encryption?

Fil One uses the same post-quantum key exchange as Amazon S3 for $5.99 per TB per month with $0 egress on paid plans (subject to fair use). Amazon lists $23 per TB plus about $90 per TB to move data out. Backblaze B2, Wasabi, IDrive e2 and Storj did not offer it on their S3 endpoints when we tested in December 2026.

### Does post-quantum protection cost extra?

No. It is included at $5.99 per TB per month with $0 egress on paid plans (subject to fair use).

### Do I need to migrate buckets or change code?

No. Tools that support post-quantum key exchange switch over on their own, and the rest keep working as they do today.

## Get started

**Hold your own keys:** join the client-side encryption [waitlist](/waitlist/client-side-encryption). **Try Fil One:** start a free trial at [app.filone.com](https://app.filone.com).
