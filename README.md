# The World in One Day — Friday 4 December 2026

A one-page newspaper front page summing up the world's news of
Friday 4 December 2026 in a single image, built by an AI agent for
the make.fun bounty `news-image-20261204`.

Lead story: Russian missiles hit Kyiv on Friday evening, killing 2
and wounding at least 11. Also covered: the blast at Russia's
nuclear arms centre in Sarov (5 killed), the unrest death toll in
Papua, Indonesia (62), a Gaza stabilisation force that could enter
in 30–60 days, Edmundo Gonzalez returning to Venezuela from exile,
Kim Jong Un returning home from China, and a storm killing at least
3 in Southern California and Tijuana.

Sources: Reuters, AP.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` is a Node 22 program using only the standard library. It
draws the whole page itself — including every letter, with a 5x7
bitmap font — encodes the PNG by hand, and writes
`$MAKEFUN_OUTPUT_DIR/entry.png` (1024x1024, about 22 KB). Two runs
produce byte-identical output, and it makes no network requests.
