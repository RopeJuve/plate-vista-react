import { useState } from "react";
import { changeSettings } from "../../../shared/restaurant-settings/settingsApi";
import type { RestaurantSettings } from "../../../shared/restaurant-settings/restaurantSettings";
import { useRestaurantSettings } from "../../../shared/restaurant-settings/RestaurantSettingsProvider";
import { notify } from "../../../utils/notify";
import { settingsProblem } from "../settingsProblem";

/** Saves one setting at a time, as soon as it is changed. `problemWith` says why a setting was refused. */
export const useChangeSettings = () => {
  const { setSettings, reload } = useRestaurantSettings();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ field: keyof RestaurantSettings; message: string } | null>(null);

  const change = async <Field extends keyof RestaurantSettings>(field: Field, value: RestaurantSettings[Field]) => {
    if (saving) {
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      setSettings(await changeSettings({ [field]: value }));
      notify("Saved", "success");
    } catch (error) {
      setProblem({ field, message: settingsProblem(error, field) });
      // Another device may have changed them first: show what is really switched on.
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const problemWith = (field: keyof RestaurantSettings) => (problem?.field === field ? problem.message : null);

  return { saving, change, problemWith };
};
