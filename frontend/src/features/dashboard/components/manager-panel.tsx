"use client";
import { useState } from "react";
import {
  KeyRound,
  Mail,
  MapPin,
  Pencil,
  ShieldBan,
  ShieldCheck,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { request } from "@/lib/api";
import type { Overview, Row } from "../types";
import { ResourceDialog, type DialogSpec } from "./resource-dialog";
import { initials } from "./workspace-identity";
import "../styles/workspace-management.css";

export function ManagerPanel({
  managers,
  locations,
  branch,
  refresh,
}: {
  managers: Row[];
  locations: Overview;
  branch: Row;
  refresh: () => Promise<void>;
}) {
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const otherBranches = locations.branches.filter((item) => item.id !== branch.id);
  const restaurantNames = new Map(locations.restaurants.map((item) => [item.id, item.name]));
  function create() {
    setDialog({
      title: "Create manager",
      description: `Create a sign-in for the manager at ${branch.name}.`,
      submitLabel: "Create manager",
      fields: (
        <>
          <label>
            Name
            <input name="name" required maxLength={120} autoComplete="off" />
          </label>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="off" />
          </label>
          <label>
            Temporary password <small>(at least 8 characters)</small>
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          </label>
        </>
      ),
      submit: async (data) => {
        await request("/manage/managers", undefined, "POST", {
          ...Object.fromEntries(data),
          branchId: branch.id,
        });
        await refresh();
      },
    });
  }
  function edit(manager: Row) {
    setDialog({
      title: "Edit manager",
      description: "Update the team member’s display name.",
      submitLabel: "Save changes",
      fields: (
        <label>
          Name
          <input name="name" required maxLength={120} defaultValue={manager.name} />
        </label>
      ),
      submit: async (data) => {
        await request(`/manage/managers/${manager.id}`, undefined, "PATCH", {
          name: data.get("name"),
        });
        await refresh();
      },
    });
  }
  function status(manager: Row) {
    setDialog({
      title: `${manager.active ? "Suspend" : "Reactivate"} ${manager.name}?`,
      description: manager.active
        ? "This manager will lose access to all assigned branches and existing sessions will be revoked. You can reactivate them later."
        : "Allow this manager to sign in again with their existing credentials.",
      destructive: !!manager.active,
      submitLabel: manager.active ? "Suspend" : "Reactivate",
      submit: async () => {
        await request(`/manage/managers/${manager.id}`, undefined, "PATCH", {
          active: !manager.active,
        });
        await refresh();
      },
    });
  }
  function assignment(manager: Row, remove: boolean) {
    setDialog({
      title: remove ? "Remove branch access?" : "Assign another branch",
      description: remove
        ? "This manager will lose access to this branch. If it is their last assignment, their account will be suspended. You can then create a replacement manager."
        : "This grants the manager access to an additional active branch in your workspace.",
      destructive: remove,
      submitLabel: remove ? "Remove access" : "Assign branch",
      fields: remove ? undefined : (
        <label>
          Branch
          <select name="branch" aria-label="Branch" defaultValue="" required>
            <option value="" disabled>
              Select a branch
            </option>
            {otherBranches.map((item) => {
              const restaurant = restaurantNames.get(item.restaurant_id ?? "");
              return (
                <option key={item.id} value={item.id}>
                  {restaurant ? `${item.name} · ${restaurant}` : item.name}
                </option>
              );
            })}
          </select>
        </label>
      ),
      submit: async (data) => {
        await request(
          `/manage/managers/${manager.id}/branches/${remove ? branch.id : data.get("branch")}`,
          undefined,
          remove ? "DELETE" : "POST",
        );
        await refresh();
      },
    });
  }
  return (
    <section
      className="panel workspace-card manager-panel"
      aria-labelledby="branch-managers-title"
      data-motion="enter"
    >
      <div className="workspace-card-heading">
        <div>
          <h2 id="branch-managers-title">{branch.name}</h2>
          <p>Branch manager</p>
        </div>
        <span className="workspace-status" data-active={managers.length > 0}>
          {managers.length ? "Manager assigned" : "Manager slot open"}
        </span>
      </div>
      {managers.map((manager) => {
        const active = manager.platform_active !== false && Boolean(manager.active);
        return (
          <article className="manager-card" key={manager.id}>
            <div className="workspace-person">
              <span className="workspace-avatar" aria-hidden="true">
                {initials(manager.name)}
              </span>
              <div>
                <h3>{manager.name}</h3>
                <p>
                  <Mail size={15} aria-hidden="true" /> {manager.email}
                </p>
              </div>
              <span className="workspace-status" data-active={active}>
                {manager.platform_active === false
                  ? "Platform suspended"
                  : active
                    ? "Active"
                    : "Suspended"}
              </span>
            </div>
            <div className="workspace-actions">
              <button type="button" className="secondary" onClick={() => edit(manager)}>
                <Pencil size={16} aria-hidden="true" /> Edit name
              </button>
              {otherBranches.length > 0 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => assignment(manager, false)}
                >
                  <MapPin size={16} aria-hidden="true" /> Assign another branch
                </button>
              )}
              <button
                type="button"
                className="secondary"
                data-danger={!!manager.active}
                onClick={() => status(manager)}
              >
                {manager.active ? (
                  <ShieldBan size={16} aria-hidden="true" />
                ) : (
                  <ShieldCheck size={16} aria-hidden="true" />
                )}
                {manager.active ? "Suspend account" : "Reactivate account"}
              </button>
              <button
                type="button"
                className="secondary"
                data-danger="true"
                onClick={() => assignment(manager, true)}
              >
                <UserMinus size={16} aria-hidden="true" /> Remove branch access
              </button>
            </div>
          </article>
        );
      })}
      {!managers.length && (
        <div className="workspace-empty manager-empty">
          <span className="workspace-card-icon">
            <UserPlus size={24} aria-hidden="true" />
          </span>
          <h3>No manager assigned</h3>
          <p>
            Create a branch manager here, or open another branch to assign its manager to this
            location.
          </p>
          <button type="button" data-tutorial="managers" onClick={create}>
            <UserPlus size={17} aria-hidden="true" /> Create manager
          </button>
        </div>
      )}
      <aside className="manager-access-note">
        <KeyRound size={19} aria-hidden="true" />
        <p>A branch can have one manager. A manager can be assigned to multiple branches.</p>
      </aside>
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </section>
  );
}
