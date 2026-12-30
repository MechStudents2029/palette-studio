# Day 4 benchmarks

Runtime: Node v24.24.0, linux 6.12.115+, CPU: Intel(R) Xeon(R) Processor (8 logical cores)

Median of 5 runs after warmup.

| operation | ops/sec | µs/op |
|---|---:|---:|
| Build showcase (normal vision) | 26,332 | 37.976 |
| Build showcase (deuteranopia, 65%) | 25,004 | 39.994 |
| Build all 12 gallery palettes | 1,971 | 507.341 |
| Encode URL state | 512,107 | 1.953 |
| Decode URL state | 273,110 | 3.662 |
| Serialize harmony CSS | 2,126,502 | 0.470 |

Encoded query length across the 12 gallery palettes: 132 to 141 characters.

## Production bundle (vite build)

| file | raw (bytes) | gzip (bytes) |
|---|---:|---:|
| index-BwewQ8R5.js | 290960 | 91362 |
| index-DSilClkG.css | 36189 | 7469 |

Total JS: 290960 bytes raw, 91362 bytes gzip. Total CSS: 36189 bytes raw, 7469 bytes gzip.

| compared with recorded v0.3.0 | v0.3.0 (bytes) | current (bytes) | change (bytes) |
|---|---:|---:|---:|
| JS raw | 270274 | 290960 | +20686 |
| JS gzip | 84814 | 91362 | +6548 |
| CSS raw | 27668 | 36189 | +8521 |
| CSS gzip | 6068 | 7469 | +1401 |
