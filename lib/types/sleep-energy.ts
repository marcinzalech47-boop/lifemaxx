export type SleepEnergyLog = {
  id: string;
  sleep_time: string;
  wake_time: string;
  sleep_hours: number;
  sleep_quality_rating: number;
  morning_energy_rating: number;
  school_energy_rating: number | null;
  workout_energy_rating: number | null;
  caffeine_time: string | null;
  notes: string;
  logged_at: string;
  created_at: string;
};

export type SleepEnergyStatus = "good" | "okay" | "low recovery";
