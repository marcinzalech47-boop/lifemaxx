export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AcneRisk = "low" | "medium" | "high";
export type NotificationMode = "smart" | "custom" | "hybrid";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          target_calories: number;
          target_weight_kg: number | null;
          max_prep_minutes: number;
          acne_sensitivity_notes: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          target_calories?: number;
          target_weight_kg?: number | null;
          max_prep_minutes?: number;
          acne_sensitivity_notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      meals: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          total_kcal: number;
          protein_g: number | null;
          carbs_g: number | null;
          fat_g: number | null;
          photo_url: string | null;
          acne_risk: AcneRisk | null;
          logged_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          total_kcal: number;
          protein_g?: number | null;
          carbs_g?: number | null;
          fat_g?: number | null;
          photo_url?: string | null;
          acne_risk?: AcneRisk | null;
          logged_at?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["meals"]["Insert"]>;
        Relationships: [];
      };
      meal_items: {
        Row: {
          id: string;
          meal_id: string;
          name: string;
          amount_text: string | null;
          kcal: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          meal_id: string;
          name: string;
          amount_text?: string | null;
          kcal?: number | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["meal_items"]["Insert"]>;
        Relationships: [];
      };
      weight_logs: {
        Row: {
          id: string;
          user_id: string;
          weight_kg: number;
          logged_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          weight_kg: number;
          logged_at: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["weight_logs"]["Insert"]>;
        Relationships: [];
      };
      fridge_items: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          quantity_text: string | null;
          kcal_per_100g: number | null;
          protein_per_100g: number | null;
          carbs_per_100g: number | null;
          fat_per_100g: number | null;
          acne_risk: AcneRisk;
          tags: string[];
          expires_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          quantity_text?: string | null;
          kcal_per_100g?: number | null;
          protein_per_100g?: number | null;
          carbs_per_100g?: number | null;
          fat_per_100g?: number | null;
          acne_risk?: AcneRisk;
          tags?: string[];
          expires_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["fridge_items"]["Insert"]>;
        Relationships: [];
      };
      daily_schedules: {
        Row: {
          id: string;
          user_id: string;
          wake_time: string;
          school_start_time: string | null;
          school_end_time: string | null;
          gym_time: string | null;
          sleep_time: string;
          can_eat_at_school: boolean;
          meals_per_day: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          wake_time: string;
          school_start_time?: string | null;
          school_end_time?: string | null;
          gym_time?: string | null;
          sleep_time: string;
          can_eat_at_school?: boolean;
          meals_per_day?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_schedules"]["Insert"]>;
        Relationships: [];
      };
      meal_timing_blocks: {
        Row: {
          id: string;
          user_id: string;
          schedule_id: string | null;
          time: string;
          label: string;
          meal_type: string;
          target_kcal: number;
          suggested_foods: Json | null;
          reason: string | null;
          acne_risk: AcneRisk | null;
          prep_minutes: number | null;
          completed: boolean;
          linked_meal_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          schedule_id?: string | null;
          time: string;
          label: string;
          meal_type: string;
          target_kcal: number;
          suggested_foods?: Json | null;
          reason?: string | null;
          acne_risk?: AcneRisk | null;
          prep_minutes?: number | null;
          completed?: boolean;
          linked_meal_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["meal_timing_blocks"]["Insert"]>;
        Relationships: [];
      };
      chat_messages: {
        Row: {
          id: string;
          user_id: string;
          role: string;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role: string;
          content: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["chat_messages"]["Insert"]>;
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          id: string;
          user_id: string;
          mode: NotificationMode;
          meal_timing_enabled: boolean;
          pre_workout_enabled: boolean;
          post_workout_enabled: boolean;
          kcal_behind_enabled: boolean;
          evening_catchup_enabled: boolean;
          weight_reminder_enabled: boolean;
          breakfast_reminder_time: string;
          school_snack_reminder_time: string;
          lunch_reminder_time: string;
          evening_catchup_time: string;
          weight_reminder_time: string;
          pre_workout_minutes_before: number;
          post_workout_minutes_after: number;
          kcal_behind_check_time: string;
          kcal_behind_threshold: number;
          evening_kcal_left_threshold: number;
          quiet_hours_start: string;
          quiet_hours_end: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          mode?: NotificationMode;
          meal_timing_enabled?: boolean;
          pre_workout_enabled?: boolean;
          post_workout_enabled?: boolean;
          kcal_behind_enabled?: boolean;
          evening_catchup_enabled?: boolean;
          weight_reminder_enabled?: boolean;
          breakfast_reminder_time?: string;
          school_snack_reminder_time?: string;
          lunch_reminder_time?: string;
          evening_catchup_time?: string;
          weight_reminder_time?: string;
          pre_workout_minutes_before?: number;
          post_workout_minutes_after?: number;
          kcal_behind_check_time?: string;
          kcal_behind_threshold?: number;
          evening_kcal_left_threshold?: number;
          quiet_hours_start?: string;
          quiet_hours_end?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["notification_preferences"]["Insert"]
        >;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
