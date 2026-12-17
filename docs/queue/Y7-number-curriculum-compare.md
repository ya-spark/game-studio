# Year 7 maths, Number strand: official V9 list vs our topics

Written 17 Dec 2026 (AEDT). Not committed. Read-only research.

## Source and limits
- Official list: fetched from www.australiancurriculum.edu.au (v9 host redirects there) using the site's own search endpoint `/conf/acara/search/api/query.json?q=AC9M7N01` ... `AC9M7N10`. The Year 7 page itself is a JavaScript shell with no text in the HTML. The search results returned the content descriptions (type CD, Year 7, Mathematics) and their elaborations. AC9M7N01 to AC9M7N09 exist; AC9M7N10 returns 0 results.
- NOT retrieved: the sub-strand headings (Number and place value, Real numbers, Money and financial mathematics, Patterns and algebra) are not in the search data, so the list below is by code, not grouped by sub-strand. I have not filled the headings from memory.
- NOT retrieved: Year 6 and Year 8 content, so "mis-yeared" notes below are only "not in the fetched Year 7 Number list", not a confirmed other year.
- Our side read: topics.yaml, skill_names.yaml, skills.yaml, docs/CURRICULUM-GAPS.md (its Year 7 section says "UNVERIFIED, from memory"), and the CSVs of packs maths_7_number_properties, integer_operations, fractions_ratios, decimals_percentages, ratio_rates, money_best_buys. Coverage is judged from the prompts in the CSVs, a keyword scan and the explanations, not every item.

## 1. Official Year 7 Number content descriptions (from the site, paraphrased)
| Code | Meaning |
|---|---|
| AC9M7N01 | Squares and square roots of perfect squares: relationship, use in problems (elaborations: squares 1 to 20, root notation, root between two consecutive numbers, patterns in squares, side length from area) |
| AC9M7N02 | Natural numbers as products of powers of primes, with exponent notation (elaborations: factors, powers of 2, lowest common multiple and greatest common divisor) |
| AC9M7N03 | Natural numbers in expanded notation using place value and powers of 10 |
| AC9M7N04 | Equivalent forms of rational numbers; rational numbers on a number line (fraction/decimal/percent equivalence, simplest form, positive and negative fractions and mixed numerals on the number line) |
| AC9M7N05 | Round decimals to a given accuracy; rounding and estimation to check answers are reasonable |
| AC9M7N06 | Four operations with positive rational numbers (fractions, decimals, percentages) using efficient strategies |
| AC9M7N07 | Compare, order, add and subtract integers (number line, less-than and greater-than notation) |
| AC9M7N08 | Recognise, represent and solve problems with ratios (part-part, part-whole, sharing in a ratio) |
| AC9M7N09 | Mathematical modelling with rational numbers and percentages, including financial contexts (profit and loss, credits and debits, proportion) |

## 2. Our Year 7 topics that relate to Number
| Topic id | Title | Pack | Items (CSV rows) | Rungs (skill_names.yaml) |
|---|---|---|---|---|
| number_properties | Number building blocks | maths_7_number_properties | 64 | Primes, factors and multiples; Squares, roots and powers; Order of operations and common factors |
| integer_operations | Working with negative numbers | maths_7_integer_operations | 26 | Add, subtract and order negatives; Multiply and divide negatives; Negatives in problems and mixed sums |
| fractions_ratios | Fractions and ratios | maths_7_fractions_ratios | 51 | Fractions, decimals and simple ratios; Fractions of amounts, simplest ratios, adding fractions; Fraction and ratio problems |
| decimals_percentages | Decimals and percentages | maths_7_decimals_percentages | 64 | Decimals and simple percentages; Percentages of amounts and decimal sums; Discounts, changes and mixed problems |
| ratio_rates | Ratio and rates | maths_7_ratio_rates | 64 | Equal ratios and simplest form; Sharing in a ratio and unit rates; Ratio and rate problems |
| money_best_buys | Money and best buys | maths_7_money_best_buys | 64 | (no authored names found in the lines read; generic names may apply) |
Other Year 7 topics (not Number): algebra_intro, angles_triangles, statistics_basics, area_perimeter_time, probability_experiments, plane_transformations, data_displays.

## 3. Comparison: official item -> our coverage
| Official | Covered by | Status | Evidence / gap |
|---|---|---|---|
| AC9M7N01 squares and roots | number_properties (rung 2) | Covered | Squares, square roots, square tile area to side, matching squares and roots. Not seen: root between two consecutive numbers, patterns in last digits |
| AC9M7N02 primes and powers | number_properties | Mostly covered | Prime or composite, factors, multiples, powers, LCM, HCF, one prime factorisation item ("prime factorisation of 12"). Only about one item on factorising into prime powers in exponent form; prime factor trees and exponent notation need more |
| AC9M7N03 expanded notation, powers of 10 | number_properties, decimals_percentages | Partly | Only "10^3" and powers items, and times-100 moves. No expanded notation or place value items found (keyword scan found none) |
| AC9M7N04 equivalent rational numbers, number line | fractions_ratios, decimals_percentages | Partly | Equivalent fractions, simplest form, mixed numbers, fraction/decimal/percent matching are covered. Missing: fractions on a number line, negative fractions and mixed numerals on a number line |
| AC9M7N05 rounding and estimation | none | Missing | Keyword scan for "round" and "estimat" found nothing in any Number pack |
| AC9M7N06 four operations, positive rationals | fractions_ratios, decimals_percentages | Partly | Fraction add, subtract, multiply covered; decimal add and multiply covered; percentage of amount covered. Missing or thin: fraction division, dividing decimals, multiplying mixed numbers, strategy language |
| AC9M7N07 integers: compare, order, add, subtract | integer_operations (rung 1) | Covered, thin | About 6 items at level 1 plus mixed items; 2 number line mentions. The pack is only 26 items, below the plan's 50 per topic |
| AC9M7N08 ratios | fractions_ratios, ratio_rates | Covered | Simplest form, equal ratios, sharing in a ratio (2 and 3 parts), part-part and part-whole |
| AC9M7N09 modelling with rationals, percentages, finance | money_best_buys, decimals_percentages | Partly | Discount, profit and loss, income and expense, budget word problems exist. These are single-step practice items, not modelling tasks (formulate, choose representation, justify) |

Counts: 9 official content descriptions. Covered or mostly covered: 4 (N01, N02, N07 thin, N08). Partly: 4 (N03, N04, N06, N09). Missing: 1 (N05).

## Our Number items outside the fetched Year 7 Number list
Judged only against the nine Year 7 descriptions above (Year 6 and 8 not fetched, so the year is unconfirmed):
- integer_operations rung 2 and 3: multiplying and dividing integers, "8 - (-3)", mixed integer sums. The official N07 is compare, order, add, subtract only.
- number_properties: cube numbers and cube items, order of operations with brackets and powers, "sum of primes below 20". Cubes and order of operations are not named in the N descriptions.
- ratio_rates: rates, speed, unit rates, map scale (1 : 50 000), three-part ratios. N08 names ratios only.
- money_best_buys: GST, simple interest, successive percentage changes, unit price comparisons. Beyond N06 and N09 wording, and partly other strands; check Year 8 and 9 before keeping.
- decimals_percentages: percentage increase and decrease, percent of a quantity as a percentage. N06 includes percentages, so likely fine.
- Other Number-like ideas in our Year 7 plan that are in the CURRICULUM-GAPS table but not in these Number descriptions: none beyond the above.

## 4. Summary
- Official Year 7 Number has 9 content descriptions (AC9M7N01 to N09). We have 6 Number topics (about 333 items); CURRICULUM-GAPS.md now understates them (its Year 7 table still says "missing, planned" for number_properties, decimals_percentages and money_best_buys, which exist).
- Biggest gaps: rounding and estimation (N05, nothing); expanded notation and place value (N03); fractions and negatives on a number line (N04); division of fractions and decimals (N06); modelling tasks (N09).
- Thin: integer_operations at 26 items.
- Possible mis-yearing to check against Years 6 and 8 (not fetched): integer multiply and divide, rates and speed, map scales, GST, simple interest.
- CURRICULUM-GAPS.md "Year 7 maths detail" is from memory; it can now be replaced by this verified list for Number. Sub-strand headings still need the owner or another fetch.
