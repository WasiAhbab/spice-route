"use client";
import { useWorkspace } from "../hooks/workspace-context";
export function ScopeSelector() {
  const { overview, restaurant, branch, chooseRestaurant, chooseBranch } = useWorkspace();
  return (
    <div className="filters">
      <label>
        Restaurant
        <select value={restaurant} onChange={(e) => chooseRestaurant(e.target.value)}>
          <option value="">Select restaurant</option>
          {overview.restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Branch
        <select value={branch} onChange={(e) => chooseBranch(e.target.value)}>
          <option value="">Select branch</option>
          {overview.branches
            .filter((b) => b.restaurant_id === restaurant)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}
