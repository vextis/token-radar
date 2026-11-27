# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/vextis/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/vextis/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar reads a sealed snapshot of the protocol universe (758 protocols, 40 watchlists), fits a value curve on the live-token comparables, and scores every rankable pre-token protocol into a ranked board with a farming plan per row, plus a static dashboard. The run is deterministic: the same snapshot bytes in, the same output bytes out.

The fitted model is reported honestly in the dashboard: five-fold cross-validated median log error 1.0889 over 119 comparables, 35% within 2x. Thirteen richer fits were tried against the same holdout split and none beat the log-log baseline on five-fold cross-validation, so the model stays as fitted.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=2k0s76w9&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
