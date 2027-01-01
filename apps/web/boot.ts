import "./style.css";
const query = new URLSearchParams(location.search);
if (query.get("mode") === "observer") {
  document.documentElement.classList.add("playing");
  document.title = "Civilized Wild 2.0 • Valley lookout";
  const main = document.querySelector("main")!;
  main.innerHTML =
    '<section><p role="status">Opening the valley…</p><a style="color:var(--gold)" href="./">Return to title</a></section>';
  import("./observer.ts")
    .then(({ openValley }) => openValley(Number(query.get("seed")) || 21))
    .catch((error) => {
      console.error(error);
      main.innerHTML =
        '<section><p role="alert">Could not load the 3D valley. Check WebGL and reload.</p><a style="color:var(--gold)" href="./">Return to title</a></section>';
    });
} else {
  const title = document.getElementById("title")!;
  title.inert = true;
  import("./main.ts").finally(() => (title.inert = false));
}
