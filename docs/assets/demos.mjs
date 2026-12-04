import { places, roads, simulateRoute } from "./network.mjs";

function renderMap(canvas, route) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.scale(scale, scale);
  context.lineCap = "round";

  const points = new Map(places.map((place) => [place.id, { x: place.x * width, y: place.y * height }]));

  function drawRoad(road, color, lineWidth, dash = []) {
    const from = points.get(road.from);
    const to = points.get(road.to);
    context.beginPath();
    context.setLineDash(dash);
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.stroke();
  }

  roads.filter(({ id }) => !route.closed.has(id)).forEach((road) => drawRoad(road, "#465c70", 1.8));
  roads.filter(({ id }) => route.closed.has(id)).forEach((road) => drawRoad(road, "#ffbc88", 2.5, [5, 5]));
  for (const road of roads.filter(({ id }) => route.active.has(id))) {
    drawRoad(road, "rgba(115, 242, 201, 0.16)", 9);
    drawRoad(road, "#73f2c9", 3);
  }
  context.setLineDash([]);

  for (const place of places) {
    const point = points.get(place.id);
    const highlighted = route.path.includes(place.id);
    const endpoint = place.id === route.start || place.id === route.goal;
    context.beginPath();
    context.arc(point.x, point.y, endpoint ? 6 : 4.5, 0, Math.PI * 2);
    context.fillStyle = highlighted ? "#73f2c9" : "#142536";
    context.strokeStyle = highlighted ? "#b3ffe9" : "#7d9ab1";
    context.lineWidth = 1.6;
    context.fill();
    context.stroke();

    context.font = `${highlighted ? 700 : 500} ${width < 380 ? 11 : 13}px "Space Grotesk", system-ui, sans-serif`;
    context.fillStyle = highlighted ? "#e4fdf5" : "#adbed0";
    context.strokeStyle = "#0b1824";
    context.lineWidth = 4;
    context.textAlign = "center";
    context.textBaseline = place.y < 0.3 ? "bottom" : "top";
    const halfLabel = context.measureText(place.name).width / 2;
    const labelX = Math.max(halfLabel + 5, Math.min(point.x, width - halfLabel - 5));
    const labelY = point.y + (place.y < 0.3 ? -9 : 9);
    context.strokeText(place.name, labelX, labelY);
    context.fillText(place.name, labelX, labelY);
  }
}

function startRouteDemo() {
  const scenario = document.querySelector("#route-scenario");
  const origin = document.querySelector("#route-origin");
  const destination = document.querySelector("#route-destination");
  const canvas = document.querySelector("#route-canvas");
  const travelTime = document.querySelector("#route-time");
  const delta = document.querySelector("#route-delta");
  const path = document.querySelector("#route-path");
  const exportButton = document.querySelector("#route-export");
  const names = new Map(places.map(({ id, name }) => [id, name]));

  for (const { id, name } of places) {
    origin.add(new Option(name, id));
    destination.add(new Option(name, id));
  }
  origin.value = "warehouse";
  destination.value = "terminal";

  let route;
  let baseline;

  function updateRoute() {
    const endpoints = { start: origin.value, goal: destination.value };
    baseline = simulateRoute("normal", endpoints);
    route = simulateRoute(scenario.value, endpoints);
    const reachable = Number.isFinite(route.minutes);
    const delay = route.minutes - baseline.minutes;
    travelTime.textContent = reachable ? route.minutes + " min" : "No route";
    delta.textContent = reachable ? (delay > 0 ? "+" : "") + delay + " min" : "N/A";
    delta.toggleAttribute("data-delay", reachable && delay > 0);
    path.textContent = reachable
      ? route.path.map((id) => names.get(id)).join(" → ")
      : "This scenario disconnects the selected locations.";
    renderMap(canvas, route);
  }

  for (const control of [scenario, origin, destination]) control.addEventListener("change", updateRoute);

  exportButton.addEventListener("click", () => {
    const labels = ["Origin", "Destination", "Scenario", "Baseline minutes", "Scenario minutes", "Delay minutes", "Route"];
    const reachable = Number.isFinite(route.minutes);
    const values = [
      names.get(route.start),
      names.get(route.goal),
      scenario.selectedOptions[0].text,
      baseline.minutes,
      reachable ? route.minutes : "",
      reachable ? route.minutes - baseline.minutes : "",
      path.textContent,
    ];
    const csv = [labels, values].map((row) => row.map((value) =>
      '"' + String(value).replaceAll('"', '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv + "\r\n"], { type: "text/csv;charset=utf-8" }));
    const download = document.createElement("a");
    download.href = url;
    download.download = "routelab-comparison.csv";
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  updateRoute();
  new ResizeObserver(() => renderMap(canvas, route)).observe(canvas);
  document.fonts.ready.then(() => renderMap(canvas, route));
}

function startBot() {
  const input = document.querySelector("#bot-input");
  const log = document.querySelector("#bot-feed");
  const queue = new Map([[101, "Confirm new delivery window"]]);
  let nextId = 102;

  function reply(command) {
    const [action, ...words] = command.split(/\s+/);
    const argument = words.join(" ");
    switch (action.toLowerCase()) {
      case "/help":
        return "/new <description> creates a ticket.\n/open lists open tickets.\n/resolve <id> closes a ticket.";
      case "/open":
        return queue.size === 0
          ? "There are no open tickets."
          : Array.from(queue, ([id, title]) => `#${id} · ${title}`).join("\n");
      case "/new": {
        if (!argument) return "Add a description after /new.";
        const id = nextId++;
        queue.set(id, argument);
        return `Opened #${id} · ${argument}`;
      }
      case "/resolve": {
        if (!/^#?\d+$/.test(argument)) return "Enter a ticket ID. For example, /resolve 101.";
        const id = Number(argument.replace(/^#/, ""));
        return queue.delete(id) ? `Resolved #${id}.` : `Ticket #${id} is not in the open queue.`;
      }
      default:
        return "Unknown command. Use /help to see available commands.";
    }
  }

  function appendMessage(speaker, message) {
    const bubble = document.createElement("p");
    const name = document.createElement("span");
    bubble.className = speaker === "You" ? "message message-user" : "message";
    name.className = "visually-hidden";
    name.textContent = `${speaker}. `;
    bubble.append(name, message);
    log.append(bubble);
  }

  function send(command) {
    appendMessage("You", command);
    appendMessage("OpsBot", reply(command));
    log.scrollTop = log.scrollHeight;
  }

  document.querySelector("#bot-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const command = input.value.trim();
    if (!command) return;
    send(command);
    input.value = "";
    input.focus();
  });

  for (const button of document.querySelectorAll("[data-command]")) {
    button.addEventListener("click", () => {
      const command = button.dataset.command;
      if (command.endsWith(" ")) {
        input.value = command;
        input.focus();
      } else {
        send(command);
      }
    });
  }
}

function startFieldLog() {
  const key = "mahdi-khaji.field-log.v1";
  const seed = [
    { id: "sample-visibility", title: "Check visibility at gate B", priority: "high", done: false },
    { id: "sample-count", title: "Confirm afternoon vehicle count", priority: "normal", done: false },
  ];
  const form = document.querySelector("#field-form");
  const input = document.querySelector("#field-input");
  const priority = document.querySelector("#field-priority");
  const list = document.querySelector("#field-items");
  const status = document.querySelector("#field-status");
  const storageLabel = document.querySelector("#field-storage");
  const filters = [...document.querySelectorAll("[data-filter]")];
  let filter = "open";
  let persistent = true;
  let items = seed;

  function useSession() {
    persistent = false;
    storageLabel.textContent = "Saved for this session";
  }

  function readItems() {
    if (!persistent) return items;
    let stored;
    try {
      stored = localStorage.getItem(key);
    } catch {
      useSession();
      return items;
    }
    if (stored === null) return seed;
    try {
      const parsed = JSON.parse(stored);
      const valid = Array.isArray(parsed) && parsed.every((item) => item
        && typeof item.id === "string" && typeof item.title === "string"
        && ["normal", "high"].includes(item.priority) && typeof item.done === "boolean");
      return valid ? parsed : seed;
    } catch {
      return seed;
    }
  }

  function save(nextItems) {
    items = nextItems;
    if (!persistent) return;
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      useSession();
    }
  }

  function render() {
    for (const button of filters) button.setAttribute("aria-pressed", String(filter === button.dataset.filter));
    const displayed = items.filter((item) => filter === "all" || item.done === (filter === "done"));
    list.replaceChildren();
    if (displayed.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty";
      empty.textContent = filter === "done" ? "No completed observations yet." : "No observations to show.";
      list.append(empty);
    }

    for (const item of displayed) {
      const row = document.createElement("li");
      const details = document.createElement("span");
      const label = document.createElement("small");
      const button = document.createElement("button");
      row.className = "field-item";
      row.dataset.priority = item.priority;
      label.textContent = item.priority === "high" ? "High priority" : "Normal priority";
      details.append(item.title, label);
      button.type = "button";
      button.dataset.itemId = item.id;
      button.textContent = item.done ? "Reopen" : "Mark done";
      button.setAttribute("aria-label", `${button.textContent} ${item.title}`);
      row.append(details, button);
      list.append(row);
    }
  }

  for (const button of filters) {
    button.addEventListener("click", () => {
      items = readItems();
      filter = button.dataset.filter;
      render();
    });
  }

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-item-id]");
    if (!button) return;
    const latest = readItems();
    const selected = latest.find((item) => item.id === button.dataset.itemId);
    if (!selected) return;
    save(latest.map((item) => item.id === selected.id ? { ...item, done: !item.done } : item));
    render();
    status.textContent = selected.done ? `Reopened ${selected.title}.` : `Completed ${selected.title}.`;
    const replacement = [...list.querySelectorAll("button")].find((item) => item.dataset.itemId === selected.id);
    (replacement ?? filters.find((item) => item.dataset.filter === filter)).focus();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    const id = crypto.getRandomValues(new Uint32Array(2)).join("-");
    save([{ id, title, priority: priority.value, done: false }, ...readItems()]);
    if (filter === "done") filter = "open";
    render();
    list.scrollTop = 0;
    status.textContent = `Added ${title}.`;
    form.reset();
    input.focus();
  });

  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      items = readItems();
      render();
    }
  });

  items = readItems();
  render();
}

startRouteDemo();
startBot();
startFieldLog();
