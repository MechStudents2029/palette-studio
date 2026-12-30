# Day 4 benchmarks

Runtime: Node v24.24.0, linux 6.12.115+, CPU: Intel(R) Xeon(R) Processor (8 logical cores)

Median of 5 runs after warmup.

| operation | ops/sec | µs/op |
|---|---:|---:|
| Build showcase (normal vision) | 25,073 | 39.884 |
| Build showcase (deuteranopia, 65%) | 28,348 | 35.276 |
| Build all 12 gallery palettes | 2,624 | 381.164 |
| Encode URL state | 604,647 | 1.654 |
| Decode URL state | 287,155 | 3.482 |
| Serialize harmony CSS | 1,664,888 | 0.601 |

Encoded query length across the 12 gallery palettes: 132 to 141 characters.

## Production bundle (vite build)

| file | raw (bytes) | gzip (bytes) |
|---|---:|---:|
| index-C00cT22E.js | 290960 | 91362 |
| index-DSilClkG.css | 36189 | 7469 |

Total JS: 290960 bytes raw, 91362 bytes gzip. Total CSS: 36189 bytes raw, 7469 bytes gzip.

| compared with recorded v0.3.0 | v0.3.0 (bytes) | current (bytes) | change (bytes) |
|---|---:|---:|---:|
| JS raw | 270274 | 290960 | +20686 |
| JS gzip | 84814 | 91362 | +6548 |
| CSS raw | 27668 | 36189 | +8521 |
| CSS gzip | 6068 | 7469 | +1401 |
