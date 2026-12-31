# DomeTangent

[Open DomeTangent · 在线体验](https://loaff123.github.io/dometangent/)

Check a 90° arc every 5° and all 19 samples look clear. Between samples the line of sight cuts 0.5° into a mask. Try **Hidden crossing** to see this happen.

DomeTangent finds a shortest path on a sky hemisphere around overlapping circular exclusions. It checks whole arcs and tells you when increasing the margin would seal a passage. Use it to teach spherical geometry, compare discretizations or inspect a small pointing problem. All angles are in degrees. **For education only. Never use it to control a telescope or determine solar safety.**

## Follow the line

Run `python3 -m http.server 8765 --bind 127.0.0.1` here and visit http://127.0.0.1:8765/ in a modern browser. No build or runtime packages. The data stays in your tab. Refresh resets it. A report includes all applied input.

1. In **Three masks**, select a segment or use the arrow keys on the slider. Follow the seven pieces of the cyan path. Toggle **Direct** to compare the obstructed shortcut.
2. In **Closing window**, try 1.9° and 2.1° of margin. Both endpoints are still clear. Only one setting permits passage.
3. In **Orion**, choose **Edit data** to inspect the star coordinates. Change the radius or paste your own input. **Download report** saves a JSON itinerary with a continuous clearance test for every segment and mask.

## Offline example

Run `node cli.mjs` for the Rigel to Betelgeuse example. The direct length is 18.605961° and the detour is 19.169317°. The mask around Alnilam is illustrative. These are three catalog positions, not a recorded slew.

```sh
echo '{"center":[0,0],"start":[315,0],"end":[45,0],"caps":[[2.5,4.5,5]],"margin":0}' > sky.json
node cli.mjs sky.json > path.json
node -e 'const p=require("./path.json"); console.log(p.status,p.length.toFixed(6),p.direct.clearances[0].toFixed(3))'
# ok 90.004381 -0.500
node cli.mjs --verify path.json
# Verified
```

Every pair is [right ascension, declination] in [0,360] and [−90,90]. Append the radius for each mask. Use 0–32 masks, radii ≥0.05° and a common added margin of 0–30°. Keep expanded radii below 89.99° and all objects wholly inside the front hemisphere about center. Endpoints must lie outside the masks. Touching a rim in transit is allowed. Near-degenerate input is rejected. See [model, numerical guards and experiments](REPORT.md).

Use `solve(input)` and `at(leg,fraction)` from engine.mjs. The CLI also accepts a JSON array on stdin with `--batch`. Reports use zero-based mask indices, while the chart starts at 1. A null length means disconnected. An invalid input exits with code 1. Verification checks the submitted geometry against a fresh optimum. Equal-length paths can differ. This does not authenticate the input.

## Reproduce

Node 24.22.3, Python 3.12.14 and Linux Chromium 156 were tested. The first two commands work offline using standard libraries. Browser tests use the lockfile and an installed Chromium. Set CHROMIUM if its path differs from /usr/bin/chromium.

```sh
npm test
BENCH=1 sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
BROWSER=1 sh tests/run.sh
```

Test output goes to dist/. The [recorded runs](evidence/) include negative controls, baselines and resource use. For static hosting copy index.html, style.css, app.mjs, cases.mjs, engine.mjs, LICENSE and .nojekyll together. MIT license.

---

## 中文

沿 90° 的直达弧每隔 5° 检查一次，19 个采样点都在遮罩外。两个采样点之间，视线却进入遮罩 0.5°。选择“隐藏的穿越”即可重现。

DomeTangent 在一个天球半球内寻找绕开圆形遮罩的最短视线路径，逐段计算连续净距，并检查余量增大到什么程度会封闭通道。遮罩可以交叠，允许沿边缘行进。**仅供教学。请勿用于控制望远镜或判断太阳观测安全。**

用 `python3 -m http.server 8765 --bind 127.0.0.1` 启动，打开 http://127.0.0.1:8765/ 并切换为简体中文。点击分段或用方向键移动滑块。选择“收窄的通道”，将余量分别设为 1.9° 和 2.1°，观察起终点都在遮罩外时通道为何会封闭。数据只在当前页面计算，刷新即重置。下载报告包含已应用的输入。

离线运行 `node cli.mjs` 可复现猎户座案例。从参宿七到参宿四，直达弧长为 18.605961°，绕过以参宿二为中心的模拟遮罩后为 19.169317°。恒星坐标来自星表，遮罩和余量由示例设定。用 `node cli.mjs --verify path.json` 可复核下载的报告。

输入格式和完整命令见上方。所有角度均用度数，每对坐标为赤经和赤纬。遮罩另加半径，最多 32 个。半径至少 0.05°，统一余量为 0–30°，外扩后半径小于 89.99°。所有对象须完全落在图心正面半球内，端点在遮罩外。临近退化的输入会被拒绝。网页编号从 1 开始，报告索引从 0 开始。模型忽略姿态、时间、硬件约束和天体移动。

运行 `npm test` 可离线检查求解器和独立 Python 对照。压力和浏览器验证见上方复现命令。详见[技术报告](REPORT.md)及[实测结果](evidence/)。采用 MIT 许可。
