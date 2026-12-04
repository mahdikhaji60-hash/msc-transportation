export const places = [
  { id: "warehouse", name: "Warehouse", x: 0.11, y: 0.48 },
  { id: "north", name: "North Hub", x: 0.31, y: 0.22 },
  { id: "market", name: "Market", x: 0.25, y: 0.79 },
  { id: "river", name: "River Junction", x: 0.59, y: 0.22 },
  { id: "depot", name: "Depot", x: 0.53, y: 0.79 },
  { id: "east", name: "East Hub", x: 0.76, y: 0.70 },
  { id: "terminal", name: "Terminal", x: 0.89, y: 0.38 },
];

export const roads = [
  { id: "warehouse-north", from: "warehouse", to: "north", minutes: 7 },
  { id: "warehouse-market", from: "warehouse", to: "market", minutes: 6 },
  { id: "north-market", from: "north", to: "market", minutes: 5 },
  { id: "bridge", from: "north", to: "river", minutes: 8 },
  { id: "north-depot", from: "north", to: "depot", minutes: 12 },
  { id: "market-depot", from: "market", to: "depot", minutes: 10 },
  { id: "river-depot", from: "river", to: "depot", minutes: 9 },
  { id: "river-east", from: "river", to: "east", minutes: 4 },
  { id: "depot-east", from: "depot", to: "east", minutes: 6 },
  { id: "east-link", from: "river", to: "terminal", minutes: 9 },
  { id: "terminal-access", from: "east", to: "terminal", minutes: 8 },
];

const scenarios = new Map([
  ["normal", []],
  ["bridge", ["bridge"]],
  ["east", ["east-link"]],
  ["isolated", ["east-link", "terminal-access"]],
]);

export function simulateRoute(scenario = "normal", { start = "warehouse", goal = "terminal" } = {}) {
  const closed = new Set(scenarios.get(scenario));
  const unvisited = new Set(places.map(({ id }) => id));
  const distances = new Map(places.map(({ id }) => [id, Infinity]));
  const previous = new Map();
  distances.set(start, 0);

  // Dijkstra's algorithm for an undirected network with positive travel times.
  while (unvisited.size > 0) {
    let current;
    let shortest = Infinity;
    for (const id of unvisited) {
      if (distances.get(id) < shortest) {
        current = id;
        shortest = distances.get(id);
      }
    }
    if (current === undefined || current === goal) break;
    unvisited.delete(current);

    for (const road of roads) {
      if (closed.has(road.id)) continue;
      const neighbor = road.from === current ? road.to : road.to === current ? road.from : undefined;
      if (!unvisited.has(neighbor)) continue;
      const candidate = shortest + road.minutes;
      if (candidate < distances.get(neighbor)) {
        distances.set(neighbor, candidate);
        previous.set(neighbor, { id: current, road: road.id });
      }
    }
  }

  const minutes = distances.get(goal);
  const path = [];
  const active = new Set();
  if (Number.isFinite(minutes)) {
    let current = goal;
    path.push(current);
    while (current !== start) {
      const step = previous.get(current);
      active.add(step.road);
      current = step.id;
      path.push(current);
    }
    path.reverse();
  }

  return { start, goal, minutes, path, active, closed };
}
