# Freight scenario analyzer

Compare freight access and delay when connections close in a directed network. This portfolio example uses a fictional freight network and sample shipment demand.

## Run it

From the repository root, run the analyzer with Python 3. No packages need to be installed.

```sh
python projects/freight-scenario-analysis/analyze.py
python projects/freight-scenario-analysis/analyze.py --csv
```

Pass a JSON path to try a different network. Use [the sample input](sample-network.json) as a template. Each link has a unique ID, a direction, and a positive travel time in whole minutes. Demand connects an origin to a destination and gives it a weight in shipment units. Each named scenario lists the link IDs to remove.

## Read the results

- **Reachability** is the share of shipment units with a path to their destination.
- **Average travel time** weights the shortest travel times by shipment units among reachable pairs.
- **Average delay** compares each still-reachable pair to its own baseline travel time. A disconnected pair affects reachability, so a lower average travel time may accompany a loss of service.

The analyzer uses Dijkstra's algorithm once per origin per scenario. The model assumes a fixed link travel time and checks route availability. Capacity and congestion effects require a different model.

[Open the RouteLab browser demo](https://mahdikhaji60-hash.github.io/msc-transportation/#routelab-title)
