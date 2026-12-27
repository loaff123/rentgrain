# Whole-cent rents under hard budgets

## Question and scope

Two people both value A at $800 and B at $200. They must cover $1,000 and neither can pay over $600. At equal prices, B's tenant stands to gain $600 by switching. Even the largest allowed difference, $600 versus $400, leaves a gain of $400. The envy-free $800 and $200 split would exceed a limit. The program keeps the limits and shows both the residual gain and the $200 uniform cap increase needed in that hypothetical.

These numerical inputs follow the opening example of [Fair Rent Division on a Budget](https://procaccia.info/wp-content/uploads/2020/03/rent-budget.pdf). The practical starting point is the distinction between envy-free outcomes discussed in the [Spliddit rent division study](https://people.cs.umass.edu/~yzick/papers/rent.ec16.pdf). Here an unaffordable alternative still counts in an envy comparison. This expresses how much a person would prefer another priced bundle. It does not predict a transaction. We optimise that measure even when zero is impossible. The cent grid, nearest feasible quotes, ties and explicit shortfalls are the focus. We did not test commercial products or collect tenant responses. The other examples and benchmarks are constructed.

## Contract and design

Rent R, values and caps are whole cents. Each tenant's values sum to R. Each assignment is a bijection. Prices are nonnegative, sum to R and respect the assigned tenant's limit. A shortfall of R minus total caps, if positive, prevents any split. Otherwise a bounded integer partition always exists before envy constraints.

For a tenant i assigned r, surplus is v[i,r] − x[r]. Envy is the largest improvement relative to this surplus, including the current room. Minimise the largest envy E, then maximise the smallest surplus F. Report every tied assignment with one price vector per assignment. Other ties in prices are possible. The hypothetical cap diagnostic lifts every cap by the same amount, clipping at R. It minimises that common increment for zero envy, without optimising F. It neither prices borrowing nor minimises the sum of cap changes.

The browser worker and Node CLI use the same solver. The renderer receives only validated numbers, generated labels and fixed translations. There is no storage or external API. Editor values are parsed as decimal strings. Audits recompute prices, caps, gains and both objective values. Replay checks completeness by solving again. The independent Python oracle avoids that shared implementation.

## Why the search is exact

1. Enumerate at most 720 assignments. For a proposed E, require x[r] − x[s] ≤ E + v[i,r] − v[i,s] for every s. For F also impose x[r] ≤ v[i,r] − F. Summing gains toward a maximum total valuation assignment cancels all prices. Hence if its value exceeds this assignment's value by more than nE, skip this assignment. At E = 0 only maximum valuation assignments matter.
2. Floyd–Warshall closes the upper bounds D on pairwise differences. A negative cycle excludes the assignment. For the box L ≤ x ≤ U, set lo[i] = max over j of L[j] − D[j,i], hi[i] = min over j of U[j] + D[i,j]. These bound every feasible vector. Closure's triangle inequalities imply both extremes satisfy all differences. If lo ≤ hi, both also respect the box. With fractional cents, interpolation reaches every total between their sums. On a grid, even two coordinates forced equal can skip totals.
3. Start at lo. Raise all coordinates equally, stopping each at hi. Each step takes the integer part of the residual divided by the active count. The componentwise minimum of two difference-feasible vectors is feasible, so clipping a uniform lift preserves the differences. Each large step either caps another coordinate or leaves a residual smaller than n. Then add single cents wherever feasible.
4. If blocked below R, each uncapped coordinate has a tight outgoing difference edge to another uncapped one. A capped endpoint would contradict feasibility of hi. Following edges finds a cycle of total length zero. Closure gives a rigid pair with D[i,j] + D[j,i] = 0. Fixing one fixes both. Try every integer within 3n of the stalled coordinate, intersected with the box. Propagate the new bounds and recurse. Each branching level fixes at least two more coordinates. If a total is reached, return that witness.

### Why 3n suffices

Let w be the stalled vector and q an exact integer solution closest in L1 distance, if one exists. The sum of δ = q − w is r with 1 ≤ r < n. Split δ into positive indicator layers {i with δ[i] ≥ k} and negative layers {i with δ[i] ≤ −k}, for k ≥ 1, discarding empty layers. Their signed sizes sum to r.

No nonempty subcollection has sum zero. Removing those layers would keep the total and move strictly closer to w. In detail, the remaining increment at coordinate i is f(δ[i]) for a common nondecreasing function f with f(0) = 0 and adjacent increments 0 or 1. Each coordinate stays between its two original values and each pairwise difference lies between the corresponding differences of w and q. Thus every constraint would still hold.

Let a and b count positive and negative coordinates. With b = 0 there are at most r layers. Otherwise, starting at zero take a positive layer when the partial sum is nonpositive, and a negative one when positive, until the required sign runs out. Partial sums including zero are all distinct and lie in [1−b,a]. This uses at most a+b−1 steps. Remaining positive layers number at most r+b−1, or remaining negative layers at most a−r. As a+b ≤ n, fewer than 3n layers suffice. In particular q's chosen coordinate is in the branch window. This proves completeness even if another coordinate must decrease. The stalled example in the tests goes from (1,1,1) to (2,2,0).

### Searches and limits

Existence is monotone as E increases, F decreases or caps increase. Binary searches use E in [0,2R], F in [−R, floor((W−R)/n)] for maximum total value W, and cap increase in [0,R]. Testing both fractional and integer feasibility distinguishes grid failures. For one fixed assignment we search lower and upper payment bounds separately to get extremes. We also intersect the box with each side of a requested amount to find its nearest neighbours. This never assumes every intermediate amount is attainable. Each trial then reoptimises F. An unchanged payment preserves the original split exactly.

With n ≤ 6 and R ≤ 100,000,000, all sums and path costs fit safely in JavaScript integers. Even a doubling bound per closure phase starting at 3R stays below 20 billion. Assignment count grows factorially. Integer branching is bounded by (6n+1) raised to floor(n/2), independent of R. These conservative bounds motivate the household size limit.

## Validation and measurements

| Gate | Test | Observed |
|---|---|---|
| No oracle mismatch on at least 300 households | Exhaust all labelled assignments and whole-cent payments, seed 20261227 | 392 inputs with 2–5 people, 3,050,440 combinations, 2,315 tied or unique winning allocations, 354 cap witnesses. All matched |
| Check grid restrictions independently | 3,000 small boxes with offsets and tied blocks, 90 household sweeps of every price, 70 rational-grid checks | All matched including nearest offers and their optimal floors |
| Reject corrupted evidence | Remove one tied allocation from the saved gap trial, also try duplicate fields and a fractional edit | All rejected |
| Same 3 s ceiling per method and ordinary case | 120 generated cases plus four worked examples | All within budget |
| 6 tenants within 10 s per stress input | 15 inputs up to 100 million cents, including 720 equal winners and a forced cycle | Maximum 23.1022 ms |
| Static UI | 320, 390, 768 and 1366 CSS pixels, both languages | Passed keyboard, labels, layout, refresh, worker, trial, caps, 720 ties, downloads and console checks |

The Python run included 93 shortfalls, 184 cases with multiple winning assignments and 38 with no cent-grid zero-envy split even ignoring caps. The cyclic three-tenant [rounding example](examples/penny.json) forces equal zero-envy prices of 100000/3 cents. Fractional feasibility would hide the unavoidable one-cent envy. The [gap trial](evidence/quote.json) shows why displaying a continuous price slider alone is misleading. During review, asking for the original T1 price in the terrace example shifted $5 between other tenants and reduced the floor to $16.25. Preserving the original and maximising each new trial's floor fixed it. The UI check now compares all unchanged payments.

### Baselines

Each method uses all permutations as its candidate space. Equal charges water-fill up to caps, distributing residual cents by tenant order. Local search starts there for each assignment and repeatedly takes the best strictly improving pair transfer at each power of two down to one cent. Both compare the same ordered objectives. Exact search also produces ties and cap diagnostics. Runs rotate the method order. The generated set uses seed 173652, 30 households each of sizes 2 through 5, R = 100000 cents, sorted random cuts for valuations, and random caps with deficits assigned to the first tenant. This distribution is artificial and asymmetric.

| Method | Worse worst envy | Same envy but worse floor | Both tied with exact | Zero envy | Median ms | Max ms |
|---|---:|---:|---:|---:|---:|---:|
| Equal with limits | 80 | 17 | 23 | 23 | 0.0146 | 3.2341 |
| Pair transfers | 8 | 13 | 99 | 46 | 0.0703 | 12.2235 |
| Exact | 0 | 0 | 120 | 46 | 0.1147 | 7.1127 |

Pair transfers matched exact on the published example and were faster at the generated median. In the terrace case both achieved zero envy, with minimum net values of $20.24 and $21.25 respectively. In the gap case the pair method stayed at $50 while the exact floor was $100. Changing two tied prices together requires a compensating move elsewhere.

Measurements used one pinned logical CPU on Linux, AMD EPYC 9V74, Node 24.22.3, 256 MiB V8 old-space limit, peak process RSS 55,424 KiB. Each time is one in-process observation, excluding startup and browser rendering. Timings are noisy. A clean replay reversed the order of the local and exact medians (0.1154 and 0.0929 ms respectively). The scores stayed identical. No general speed advantage follows. The stored [raw rows](evidence/benchmark.json) include all inputs and counterexamples. Reproduction should compare scores, not individual timings. Browser tests used Chromium on Linux and emulated viewport sizes. No physical phone, assistive technology study or other browser engine was tested.

The implementation, diagrams and fixtures are covered by [MIT](LICENSE). No runtime packages are bundled. Browser test dependencies are Playwright (Apache-2.0), pyee (MIT), greenlet (MIT and PSF terms) and typing_extensions (PSF). Python's standard library suffices for enumeration and archive building. See [commands](README.md), [oracle totals](evidence/reference.json) and [browser log](evidence/browser.txt).
