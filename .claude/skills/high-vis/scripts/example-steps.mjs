// Example steps for drive.mjs: a player page in both themes, then the chart after switching stats.
// Ja'Marr Chase (4362628) is cached; use scripts/cache_lookup.py to check other players first.
export default async ({nav, js, shot, sleep, click, theme}) => {
  await nav("/players?player-id=4362628", 5000);
  for (const t of ["dark", "light"]) {
    await theme(t);
    await sleep(300);
    await js(() => window.scrollTo(0, 0));
    await shot(`player-${t}`);
  }

  // open the stat picker and choose an option by its label
  const trigger = await js(() => {
    const b = document.querySelector(".line-chart button[data-slot=trigger]");
    b.scrollIntoView({block: "center"});
    const r = b.getBoundingClientRect();
    return {x: r.x + r.width / 2, y: r.y + r.height / 2};
  });
  await click(trigger.x, trigger.y);
  await sleep(500);
  const option = await js((label) => {
    const el = [...document.querySelectorAll("[role=option]")].find((e) => e.textContent.trim() === label);
    if (!el) return null;
    el.scrollIntoView({block: "center"});
    const r = el.getBoundingClientRect();
    return {x: r.x + r.width / 2, y: r.y + r.height / 2};
  }, "Rec Yds");
  if (option) await click(option.x, option.y);
  await sleep(600);
  console.log("y ticks:", await js(() => [...document.querySelectorAll(".recharts-yAxis .recharts-cartesian-axis-tick-value")].map((t) => t.textContent)));
  await shot("chart-rec-yds", ".line-chart");
};
