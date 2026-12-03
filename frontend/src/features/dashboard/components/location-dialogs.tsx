import { request } from "@/lib/api";
import type { Row } from "../types";
import type { DialogSpec } from "./resource-dialog";

type LocationType = "restaurants" | "branches";
type Refresh = () => Promise<void>;

export function createLocation(
  refresh: Refresh,
  onRestaurantCreated?: (id: string) => void,
  restaurantId?: string,
): DialogSpec {
  const branch = Boolean(restaurantId);
  const title = branch ? "Add branch" : "Add restaurant";

  return {
    title,
    description: branch
      ? "Give guests a recognizable name for this location. You can add tables and QR codes next."
      : "Use the restaurant name guests recognize. You can add its branches after saving.",
    submitLabel: title,
    fields: (
      <>
        <label>
          {branch ? "Branch name" : "Restaurant name"}
          <input name="name" required maxLength={120} />
        </label>
        {branch && (
          <label>
            Address <small>(optional)</small>
            <input name="address" maxLength={300} />
          </label>
        )}
      </>
    ),
    submit: async (data) => {
      const { id } = await request<{ id: string }>(
        branch ? "/manage/branches" : "/manage/restaurants",
        undefined,
        "POST",
        { ...Object.fromEntries(data), restaurantId },
      );
      await refresh();
      if (!branch) onRestaurantCreated?.(id);
    },
  };
}

export function editLocation(row: Row, type: LocationType, refresh: Refresh): DialogSpec {
  const branch = type === "branches";
  return {
    title: `Edit ${branch ? "branch" : "restaurant"}`,
    description: "Update the details shown in your workspace and guest feedback form.",
    submitLabel: "Save changes",
    fields: (
      <>
        <label>
          Name
          <input name="name" required maxLength={120} defaultValue={row.name} />
        </label>
        {branch && (
          <label>
            Address
            <input name="address" maxLength={300} defaultValue={row.address || ""} />
          </label>
        )}
      </>
    ),
    submit: async (data) => {
      await request(`/manage/${type}/${row.id}`, undefined, "PATCH", Object.fromEntries(data));
      await refresh();
    },
  };
}
export function guestBranding(row: Row, refresh: Refresh): DialogSpec {
  return {
    title: "Guest feedback settings",
    description:
      "Customize messages shown to guests in every language. Leave them empty to use the built-in translated text. Contact collection remains optional for guests.",
    submitLabel: "Save feedback settings",
    fields: (
      <>
        <label>
          Welcome message
          <textarea
            name="welcome"
            rows={3}
            maxLength={240}
            defaultValue={row.welcome_message || ""}
          />
        </label>
        <label>
          Thank-you message
          <textarea
            name="thanks"
            rows={3}
            maxLength={240}
            defaultValue={row.thank_you_message || ""}
          />
        </label>
        <label className="check-inline">
          <input name="contact" type="checkbox" defaultChecked={row.collect_contact !== false} />{" "}
          Allow optional name and phone fields
        </label>
      </>
    ),
    submit: async (data) => {
      await request(`/manage/restaurants/${row.id}/branding`, undefined, "PATCH", {
        welcomeMessage: data.get("welcome"),
        thankYouMessage: data.get("thanks"),
        collectContact: data.has("contact"),
      });
      await refresh();
    },
  };
}
export function archiveLocation(row: Row, type: LocationType, refresh: Refresh): DialogSpec {
  const restoring = !!row.archived;
  const kind = type === "branches" ? "branch" : "restaurant";
  return {
    title: `${restoring ? "Restore" : "Archive"} ${row.name}?`,
    description: restoring
      ? `Return this ${kind} to the active workspace. Previously disabled tables remain disabled. A suspended restaurant must be reactivated by the platform administrator.`
      : `This ${kind} will leave the active workspace and its QR links will stop accepting feedback. Existing feedback, tables, reports and manager assignments will be retained. You can restore it later.`,
    submitLabel: restoring ? "Restore" : "Archive",
    destructive: !restoring,
    submit: async () => {
      await request(`/manage/${type}/${row.id}`, undefined, "PATCH", { archived: !restoring });
      await refresh();
    },
  };
}
