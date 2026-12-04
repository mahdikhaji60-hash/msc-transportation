"""Compare freight accessibility across directed-network closure scenarios."""
import argparse
import csv
import heapq
import json
import sys
from pathlib import Path


def load_network(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    links = data["links"]
    demand = data["demand"]
    scenarios = data["scenarios"]

    if not isinstance(links, list) or not links or not isinstance(demand, list) or not demand:
        raise ValueError("Provide at least one link and one demand entry.")
    if not isinstance(scenarios, dict) or "Baseline" in scenarios:
        raise ValueError("Scenarios must map unique names to closed link IDs. Baseline is reserved.")

    link_ids = set()
    nodes = set()
    for link in links:
        link_id, origin, destination, minutes = (link[key] for key in ("id", "from", "to", "minutes"))
        if any(not isinstance(value, str) or not value.strip() for value in (link_id, origin, destination)):
            raise ValueError("Link IDs and node names must be nonempty strings.")
        if link_id in link_ids:
            raise ValueError(f"Duplicate link ID: {link_id}.")
        if type(minutes) is not int or minutes <= 0:
            raise ValueError(f"{link_id} needs a positive whole number of travel minutes.")
        link_ids.add(link_id)
        nodes.update((origin, destination))

    for entry in demand:
        if entry["from"] not in nodes or entry["to"] not in nodes:
            raise ValueError("Demand endpoints must appear in the network.")
        if type(entry["units"]) is not int or entry["units"] <= 0:
            raise ValueError("Demand must be a positive whole number of shipment units.")

    for name, closures in scenarios.items():
        if not name.strip() or not isinstance(closures, list) or not set(closures) <= link_ids:
            raise ValueError(f"Scenario {name!r} must list known link IDs.")
    return links, demand, scenarios


def shortest_times(graph, origin):
    times = {origin: 0}
    queue = [(0, origin)]
    while queue:
        minutes, node = heapq.heappop(queue)
        if minutes != times[node]:
            continue
        for destination, length in graph.get(node, ()):
            candidate = minutes + length
            if destination not in times or candidate < times[destination]:
                times[destination] = candidate
                heapq.heappush(queue, (candidate, destination))
    return times


def demand_travel_times(links, demand, closures):
    graph = {}
    closed = set(closures)
    for link in links:
        if link["id"] not in closed:
            graph.setdefault(link["from"], []).append((link["to"], link["minutes"]))
    origins = {entry["from"] for entry in demand}
    times = {origin: shortest_times(graph, origin) for origin in origins}
    return [times[entry["from"]].get(entry["to"]) for entry in demand]


def analyze(links, demand, scenarios):
    baseline = demand_travel_times(links, demand, [])
    if None in baseline:
        raise ValueError("Every demand pair must be reachable in the baseline.")
    units = [entry["units"] for entry in demand]
    total = sum(units)

    for name, closures in {"Baseline": [], **scenarios}.items():
        times = demand_travel_times(links, demand, closures)
        served = travel = delay = 0
        for count, before, after in zip(units, baseline, times):
            if after is not None:
                served += count
                travel += count * after
                delay += count * (after - before)

        yield {
            "scenario": name,
            "reachable_units": served,
            "total_units": total,
            "reachability_pct": round(100 * served / total, 2),
            "weighted_travel_minutes": round(travel / served, 2) if served else None,
            "weighted_delay_minutes": round(delay / served, 2) if served else None,
        }


def display(results):
    headings = ("Scenario", "Reachable", "Reachability", "Avg travel (min)", "Avg delay (min)")
    rows = []
    for row in results:
        travel = row["weighted_travel_minutes"]
        delay = row["weighted_delay_minutes"]
        rows.append((
            row["scenario"],
            f'{row["reachable_units"]}/{row["total_units"]}',
            f'{row["reachability_pct"]:.1f}%',
            "n/a" if travel is None else f"{travel:.2f}",
            "n/a" if delay is None else f"{delay:.2f}",
        ))
    widths = [max(map(len, column)) for column in zip(headings, *rows)]
    for row in [headings, *rows]:
        print("  ".join(value.ljust(width) for value, width in zip(row, widths)).rstrip())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("network", nargs="?", type=Path, default=Path(__file__).with_name("sample-network.json"))
    parser.add_argument("--csv", action="store_true", help="Write CSV to standard output.")
    args = parser.parse_args()
    try:
        results = list(analyze(*load_network(args.network)))
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.error(str(error))

    if args.csv:
        writer = csv.DictWriter(sys.stdout, fieldnames=list(results[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)
    else:
        display(results)


if __name__ == "__main__":
    main()
