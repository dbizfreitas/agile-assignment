export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      allocation_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_user_id: string | null
          allocation_id: string
          batch_id: string
          created_at: string
          id: number
          jira_project: string
          new_data: Json | null
          new_dev_id: string | null
          new_dev_name: string | null
          new_sprint_code: string | null
          new_sprint_id: string | null
          old_data: Json | null
          old_dev_id: string | null
          old_dev_name: string | null
          old_sprint_code: string | null
          old_sprint_id: string | null
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_user_id?: string | null
          allocation_id: string
          batch_id?: string
          created_at?: string
          id?: number
          jira_project: string
          new_data?: Json | null
          new_dev_id?: string | null
          new_dev_name?: string | null
          new_sprint_code?: string | null
          new_sprint_id?: string | null
          old_data?: Json | null
          old_dev_id?: string | null
          old_dev_name?: string | null
          old_sprint_code?: string | null
          old_sprint_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_user_id?: string | null
          allocation_id?: string
          batch_id?: string
          created_at?: string
          id?: number
          jira_project?: string
          new_data?: Json | null
          new_dev_id?: string | null
          new_dev_name?: string | null
          new_sprint_code?: string | null
          new_sprint_id?: string | null
          old_data?: Json | null
          old_dev_id?: string | null
          old_dev_name?: string | null
          old_sprint_code?: string | null
          old_sprint_id?: string | null
        }
        Relationships: []
      }
      allocation_categories: {
        Row: {
          color: string
          created_at: string
          id: string
          jira_project: string
          name: string
          position: number
          tipos: Database["public"]["Enums"]["allocation_tipo"][]
        }
        Insert: {
          color: string
          created_at?: string
          id?: string
          jira_project: string
          name: string
          position?: number
          tipos?: Database["public"]["Enums"]["allocation_tipo"][]
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          jira_project?: string
          name?: string
          position?: number
          tipos?: Database["public"]["Enums"]["allocation_tipo"][]
        }
        Relationships: []
      }
      allocations: {
        Row: {
          category_id: string | null
          created_at: string
          dev_id: string
          id: string
          jira_project: string
          notes: string | null
          position: number
          sprint_id: string
          status: Database["public"]["Enums"]["allocation_status"]
          tickets: Json
          tipo: Database["public"]["Enums"]["allocation_tipo"]
          title: string
          updated_at: string
          week_end: number | null
          week_start: number | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          dev_id: string
          id?: string
          jira_project: string
          notes?: string | null
          position?: number
          sprint_id: string
          status?: Database["public"]["Enums"]["allocation_status"]
          tickets?: Json
          tipo?: Database["public"]["Enums"]["allocation_tipo"]
          title: string
          updated_at?: string
          week_end?: number | null
          week_start?: number | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          dev_id?: string
          id?: string
          jira_project?: string
          notes?: string | null
          position?: number
          sprint_id?: string
          status?: Database["public"]["Enums"]["allocation_status"]
          tickets?: Json
          tipo?: Database["public"]["Enums"]["allocation_tipo"]
          title?: string
          updated_at?: string
          week_end?: number | null
          week_start?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "allocations_category_project_fkey"
            columns: ["category_id", "jira_project"]
            isOneToOne: false
            referencedRelation: "allocation_categories"
            referencedColumns: ["id", "jira_project"]
          },
          {
            foreignKeyName: "allocations_dev_id_fkey"
            columns: ["dev_id"]
            isOneToOne: false
            referencedRelation: "devs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocations_dev_project_fkey"
            columns: ["dev_id", "jira_project"]
            isOneToOne: false
            referencedRelation: "devs"
            referencedColumns: ["id", "jira_project"]
          },
          {
            foreignKeyName: "allocations_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "sprints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocations_sprint_project_fkey"
            columns: ["sprint_id", "jira_project"]
            isOneToOne: false
            referencedRelation: "sprints"
            referencedColumns: ["id", "jira_project"]
          },
        ]
      }
      devs: {
        Row: {
          available_from: string | null
          available_to: string | null
          created_at: string
          id: string
          initials: string
          jira_project: string
          name: string
          position: number
          team_id: string
        }
        Insert: {
          available_from?: string | null
          available_to?: string | null
          created_at?: string
          id?: string
          initials?: string
          jira_project: string
          name: string
          position?: number
          team_id: string
        }
        Update: {
          available_from?: string | null
          available_to?: string | null
          created_at?: string
          id?: string
          initials?: string
          jira_project?: string
          name?: string
          position?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devs_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devs_team_project_fkey"
            columns: ["team_id", "jira_project"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "jira_project"]
          },
        ]
      }
      invitations: {
        Row: {
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["app_role"]
          routes: Database["public"]["Enums"]["app_route"][]
        }
        Insert: {
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          role: Database["public"]["Enums"]["app_role"]
          routes?: Database["public"]["Enums"]["app_route"][]
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["app_role"]
          routes?: Database["public"]["Enums"]["app_route"][]
        }
        Relationships: []
      }
      retro_participants: {
        Row: {
          color: string | null
          created_at: string
          email: string
          id: string
          jira_project: string
          name: string
          photo_data_url: string | null
          photo_fetched_at: string | null
          sort_order: number
        }
        Insert: {
          color?: string | null
          created_at?: string
          email: string
          id?: string
          jira_project: string
          name: string
          photo_data_url?: string | null
          photo_fetched_at?: string | null
          sort_order: number
        }
        Update: {
          color?: string | null
          created_at?: string
          email?: string
          id?: string
          jira_project?: string
          name?: string
          photo_data_url?: string | null
          photo_fetched_at?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      retro_roulette_state: {
        Row: {
          drawn_emails: string[]
          jira_project: string
          last_winner_email: string | null
          skipped_emails: string[]
          updated_at: string
        }
        Insert: {
          drawn_emails?: string[]
          jira_project: string
          last_winner_email?: string | null
          skipped_emails?: string[]
          updated_at?: string
        }
        Update: {
          drawn_emails?: string[]
          jira_project?: string
          last_winner_email?: string | null
          skipped_emails?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      role_audit_log: {
        Row: {
          action: Database["public"]["Enums"]["role_audit_action"]
          actor_email: string | null
          actor_user_id: string | null
          created_at: string
          id: string
          new_role: Database["public"]["Enums"]["app_role"] | null
          previous_role: Database["public"]["Enums"]["app_role"] | null
          route: Database["public"]["Enums"]["app_route"] | null
          target_email: string | null
          target_user_id: string | null
        }
        Insert: {
          action: Database["public"]["Enums"]["role_audit_action"]
          actor_email?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          new_role?: Database["public"]["Enums"]["app_role"] | null
          previous_role?: Database["public"]["Enums"]["app_role"] | null
          route?: Database["public"]["Enums"]["app_route"] | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["role_audit_action"]
          actor_email?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          new_role?: Database["public"]["Enums"]["app_role"] | null
          previous_role?: Database["public"]["Enums"]["app_role"] | null
          route?: Database["public"]["Enums"]["app_route"] | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      sprints: {
        Row: {
          code: string
          created_at: string
          days: number
          end_date: string
          id: string
          jira_project: string
          planning_locked_at: string | null
          position: number
          quarter: string
          start_date: string
        }
        Insert: {
          code: string
          created_at?: string
          days?: number
          end_date: string
          id?: string
          jira_project: string
          planning_locked_at?: string | null
          position?: number
          quarter?: string
          start_date: string
        }
        Update: {
          code?: string
          created_at?: string
          days?: number
          end_date?: string
          id?: string
          jira_project?: string
          planning_locked_at?: string | null
          position?: number
          quarter?: string
          start_date?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          color: string
          created_at: string
          id: string
          jira_project: string
          name: string
          position: number
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          jira_project: string
          name: string
          position?: number
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          jira_project?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_route_access: {
        Row: {
          created_at: string
          granted_by: string | null
          route: Database["public"]["Enums"]["app_route"]
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          route: Database["public"]["Enums"]["app_route"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          route?: Database["public"]["Enums"]["app_route"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allocation_ticket_urls_valid: {
        Args: { tickets: Json }
        Returns: boolean
      }
      apply_allocation_changes: {
        Args: { _changes: Json }
        Returns: Database["public"]["Tables"]["allocations"]["Row"][]
      }
      cancel_invitation: { Args: { _email: string }; Returns: undefined }
      create_invitation: {
        Args: {
          _email: string
          _role: Database["public"]["Enums"]["app_role"]
          _routes?: Database["public"]["Enums"]["app_route"][]
        }
        Returns: string
      }
      delete_platform_user: { Args: { _target: string }; Returns: undefined }
      delete_team: {
        Args: { _target?: string; _team: string }
        Returns: undefined
      }
      provision_sso_user: { Args: { p_user_id: string }; Returns: boolean }
      record_access_link: { Args: { _email: string }; Returns: boolean }
      reset_roulette: { Args: { _project: string }; Returns: undefined }
      set_user_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _target: string
        }
        Returns: undefined
      }
      set_user_routes: {
        Args: {
          _routes: Database["public"]["Enums"]["app_route"][]
          _target: string
        }
        Returns: undefined
      }
      skip_participant: {
        Args: { _email: string; _project: string }
        Returns: undefined
      }
      spin_roulette: { Args: { _project: string }; Returns: string }
      ticket_url_is_valid: { Args: { url: string }; Returns: boolean }
      unmark_participant: {
        Args: { _email: string; _project: string }
        Returns: undefined
      }
      unskip_participant: {
        Args: { _email: string; _project: string }
        Returns: undefined
      }
    }
    Enums: {
      allocation_status: "nao_especificada" | "especificada"
      allocation_tipo: "planejado" | "bug" | "evolutiva" | "ferias"
      app_role: "admin" | "editor" | "viewer"
      app_route: "compromisso" | "cycle-time" | "retrospectivas" | "alocacoes"
      role_audit_action:
        | "invite"
        | "grant"
        | "revoke"
        | "bootstrap"
        | "cancel"
        | "route_grant"
        | "route_revoke"
        | "delete"
        | "access_link"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      allocation_status: ["nao_especificada", "especificada"],
      allocation_tipo: ["planejado", "bug", "evolutiva", "ferias"],
      app_role: ["admin", "editor", "viewer"],
      app_route: ["compromisso", "cycle-time", "retrospectivas", "alocacoes"],
      role_audit_action: [
        "invite",
        "grant",
        "revoke",
        "bootstrap",
        "cancel",
        "route_grant",
        "route_revoke",
        "delete",
        "access_link",
      ],
    },
  },
} as const
