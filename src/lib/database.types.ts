// Mirrors supabase/migrations. Can be replaced by generated types at any time:
//   npm run db:types
// App code should import row types from "@/lib/types", not from this file.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          display_name: string | null;
          role: string;
          banned: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          display_name?: string | null;
          role?: string;
          banned?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          display_name?: string | null;
          role?: string;
          banned?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cv_profile: {
        Row: {
          id: number;
          full_name: string;
          headline: string;
          summary_md: string;
          location: string;
          email: string;
          avatar_url: string | null;
          links: Json;
          updated_at: string;
        };
        Insert: {
          id?: number;
          full_name?: string;
          headline?: string;
          summary_md?: string;
          location?: string;
          email?: string;
          avatar_url?: string | null;
          links?: Json;
          updated_at?: string;
        };
        Update: {
          id?: number;
          full_name?: string;
          headline?: string;
          summary_md?: string;
          location?: string;
          email?: string;
          avatar_url?: string | null;
          links?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      cv_sections: {
        Row: {
          id: string;
          kind: string;
          title: string;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          kind?: string;
          title: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          kind?: string;
          title?: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cv_items: {
        Row: {
          id: string;
          section_id: string;
          title: string;
          subtitle: string;
          org: string;
          location: string;
          start_date: string | null;
          end_date: string | null;
          is_current: boolean;
          description_md: string;
          url: string | null;
          tags: string[];
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          section_id: string;
          title: string;
          subtitle?: string;
          org?: string;
          location?: string;
          start_date?: string | null;
          end_date?: string | null;
          is_current?: boolean;
          description_md?: string;
          url?: string | null;
          tags?: string[];
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          section_id?: string;
          title?: string;
          subtitle?: string;
          org?: string;
          location?: string;
          start_date?: string | null;
          end_date?: string | null;
          is_current?: boolean;
          description_md?: string;
          url?: string | null;
          tags?: string[];
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cv_items_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "cv_sections";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          id: string;
          slug: string;
          title: string;
          short_description: string;
          body_md: string;
          cover_image_url: string | null;
          tags: string[];
          component_key: string | null;
          external_url: string | null;
          repo_url: string | null;
          status: string;
          access_mode: string;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          short_description?: string;
          body_md?: string;
          cover_image_url?: string | null;
          tags?: string[];
          component_key?: string | null;
          external_url?: string | null;
          repo_url?: string | null;
          status?: string;
          access_mode?: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          short_description?: string;
          body_md?: string;
          cover_image_url?: string | null;
          tags?: string[];
          component_key?: string | null;
          external_url?: string | null;
          repo_url?: string | null;
          status?: string;
          access_mode?: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_members: {
        Row: {
          project_id: string;
          user_id: string;
          role: string;
          created_at: string;
        };
        Insert: {
          project_id: string;
          user_id: string;
          role?: string;
          created_at?: string;
        };
        Update: {
          project_id?: string;
          user_id?: string;
          role?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      project_invites: {
        Row: {
          id: string;
          project_id: string;
          email: string;
          token: string;
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          email: string;
          token?: string;
          expires_at?: string;
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          email?: string;
          token?: string;
          expires_at?: string;
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_invites_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      todo_lists: {
        Row: {
          id: string;
          project_id: string;
          owner_id: string;
          name: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          owner_id?: string;
          name: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          owner_id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      todo_items: {
        Row: {
          id: string;
          list_id: string;
          owner_id: string;
          text: string;
          done: boolean;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          list_id: string;
          owner_id?: string;
          text: string;
          done?: boolean;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          list_id?: string;
          owner_id?: string;
          text?: string;
          done?: boolean;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "todo_items_list_id_fkey";
            columns: ["list_id"];
            isOneToOne: false;
            referencedRelation: "todo_lists";
            referencedColumns: ["id"];
          },
        ];
      };
      maint_categories: {
        Row: {
          id: string;
          project_id: string;
          owner_id: string;
          name: string;
          emoji: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          owner_id?: string;
          name: string;
          emoji?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          owner_id?: string;
          name?: string;
          emoji?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      maint_items: {
        Row: {
          id: string;
          project_id: string;
          owner_id: string;
          category_id: string | null;
          name: string;
          notes: string;
          interval_value: number;
          interval_unit: string;
          last_done_at: string;
          remind_days_before: number;
          last_notified_stage: string | null;
          last_notified_on: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          owner_id?: string;
          category_id?: string | null;
          name: string;
          notes?: string;
          interval_value: number;
          interval_unit: string;
          last_done_at?: string;
          remind_days_before?: number;
          last_notified_stage?: string | null;
          last_notified_on?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          owner_id?: string;
          category_id?: string | null;
          name?: string;
          notes?: string;
          interval_value?: number;
          interval_unit?: string;
          last_done_at?: string;
          remind_days_before?: number;
          last_notified_stage?: string | null;
          last_notified_on?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      maint_logs: {
        Row: {
          id: string;
          item_id: string;
          owner_id: string;
          done_at: string;
          note: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          owner_id?: string;
          done_at: string;
          note?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          item_id?: string;
          owner_id?: string;
          done_at?: string;
          note?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "maint_logs_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "maint_items";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string;
          time_zone: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string;
          time_zone?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          user_agent?: string;
          time_zone?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: { Args: never; Returns: boolean };
      is_banned: { Args: never; Returns: boolean };
      release_storage_ownership: { Args: { p_user_id: string }; Returns: undefined };
      can_access_project: { Args: { p_project_id: string }; Returns: boolean };
      accept_project_invite: { Args: { p_token: string }; Returns: string };
      admin_add_project_member: { Args: { p_email: string; p_project_id: string }; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
