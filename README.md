# RentGrain

[Open RentGrain](https://loaff123.github.io/rentgrain/) · [简体中文](#简体中文)

Four people share a $1,200 rental. One split charges $268.75, $338.75, $303.75 and $288.75. Given the [four sets of valuations](examples/terrace.json), nobody would gain by switching rooms at those prices. Two room assignments tie. Both leave every tenant at least $21.25 of net value.

RentGrain assigns rooms and prices to 2–6 people with individual spending limits. It balances to the cent. It first minimises the biggest gain anyone could get by switching rooms, then maximises the lowest net value. If zero envy is impossible, you can see how much remains, whether whole cents are the obstacle and whether the budgets even cover rent.

## Try it

Run `node cli.mjs demo` with Node 24. No packages, sign-in or network needed. To use the browser interface locally, run `python3 -m http.server 8000 --bind 127.0.0.1` here and open http://127.0.0.1:8000/ in a modern browser. The calculator runs on your device. Use HTTP for the module worker.

1. Select **Edit household**. Use one period and currency. Enter the rent, each person's maximum payment and how they would divide the entire rent among rooms. Each row of room values must add up to the rent. Keep everyone's room order consistent.
2. Select a tied plan, then a tenant. Compare the net gain from each possible switch, even to rooms above that person's budget. A negative net value means the tenant pays more than their valuation.
3. Try **One-cent gap**. T3 can pay $300.00 or $300.02. The two other rents must be equal, so $300.01 is impossible. Trials keep the rooms and the lowest achievable worst envy fixed and optimise the lowest net value again. The endpoints alone do not tell you which cents are feasible.
4. **Plan CSV** exports the selected original plan. **Full report JSON** also includes any completed trial and private valuations. Keep both JSON files private. Reloading clears edits.

## Command line

Input uses integer cents from 0 to total rent. Rent must be positive and at most 100,000,000 cents. Supply only these three literal keys. Rows and caps follow tenant order. Columns follow room order. File size limit is 8,192 UTF-16 code units for input.

```json
{"rent":100000,"caps":[60000,60000],"values":[[80000,20000],[80000,20000]]}
```

```sh
node cli.mjs csv examples/budget.json
# tenant,room,payment
# T1,A,600.00
# T2,B,400.00
node cli.mjs solve examples/budget.json > split.json
node cli.mjs verify examples/budget.json split.json
node cli.mjs quote examples/gap.json 1 3 30001
```

CLI option and tenant numbers start at 1. JSON indices start at 0. In each choice, `rooms[i]` is tenant i's room and `prices[r]` is room r's price. All money in JSON is in cents. The hypothetical `witness` uses increased caps when `uplift` is positive. It is never used in the payment export. A null uplift means whole-cent zero envy is impossible even without spending limits. Verification recomputes the entire report.

## Evidence and limits

On 120 generated households the exact method improved on local payment transfers in 21 cases and tied in 99. Both reached zero envy in 46. The median speed ranking changed on a repeat run. The [technical report](REPORT.md) describes the proof, counterexamples, input sources and [measurements](evidence/benchmark.json).

Only one room per person, nonnegative prices and additive money utility. No joint bedrooms, side payments, guarantee of honest reporting, legal advice or field validation. The pictures are schematic. A higher limit is a diagnostic, never a recommendation. Review the result together.

```sh
node --test test.mjs
python3 -B reference.py
node --max-old-space-size=256 benchmark.mjs > results.json
# Optional browser checks require chromium on PATH
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -B browser.py shots
python3 -B release.py --site site.zip
python3 -B release.py source.zip
```

Use fresh output names. The source ZIP includes MANIFEST.sha256. Run `sha256sum -c MANIFEST.sha256` inside the extracted RentGrain directory. See [runtime versions](runtime.lock) and [MIT licence](LICENSE).

## 简体中文

四人合租，总租金 $1,200。按照[默认案例](examples/terrace.json)的估值，每人分别付 $268.75、$338.75、$303.75 和 $288.75，任何人按标价换房都无法获益。两种分房方式并列，每人净收益至少 $21.25。

用 Node 24 执行 `node cli.mjs demo` 可离线试算。也可在源码目录执行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 http://127.0.0.1:8000/ 后选择简体中文。计算在浏览器内完成，刷新会清空编辑内容。

- 点“编辑合租信息”。2 至 6 人，每人一间。统一租期、币种和房间顺序，每人填写个人付款上限和房间估值，估值合计必须等于总租金。网页用元，JSON 用整数分。
- 净收益是个人估值减房价。先最小化全体最大的换房收益，再最大化最低净收益。比较包含超出预算的其他房间，实际分配必须满足各人预算。若有人净收益为负，需共同复核。
- 选择“一分之差”。第三人能支付 $300.00 或 $300.02，唯独中间的 $300.01 会让另外两人无法按分平分剩余租金。试算保持房间与最大嫉妒值不变，重新优化最低净收益。CSV 始终导出所选正式方案。完整 JSON 包含估值和试算，请私下保管。
- 上方命令可复现实验。CLI 的方案与租客从 1 编号，JSON 从 0 编号。120 组合成案例中，相比局部调价有 21 组改进、99 组持平，复跑时两者中位耗时的快慢顺序发生变化。详见[技术报告](REPORT.md)。

预算上调仅用于解释冲突。模型不涵盖多人共用一间、负租金、额外补贴或策略性报价，未在真实租约中验证。采用 MIT 许可。
