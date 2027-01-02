import type { CropType } from './gameRules';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      player_profiles: {
        Row: {
          user_id: string;
          username: string | null;
          nickname: string;
          is_admin: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          username?: string | null;
          nickname: string;
          is_admin?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          username?: string | null;
          nickname?: string;
          is_admin?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_config: {
        Row: {
          id: boolean;
          maintenance: boolean;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          maintenance?: boolean;
          updated_at?: string;
        };
        Update: {
          maintenance?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      friend_requests: {
        Row: {
          id: string;
          sender_id: string;
          recipient_id: string;
          status: 'pending' | 'accepted' | 'declined';
          created_at: string;
          responded_at: string | null;
        };
        Insert: {
          id?: string;
          sender_id: string;
          recipient_id: string;
          status?: 'pending' | 'accepted' | 'declined';
          created_at?: string;
          responded_at?: string | null;
        };
        Update: {
          status?: 'pending' | 'accepted' | 'declined';
          responded_at?: string | null;
        };
        Relationships: [];
      };
      player_blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      fireworks_tickets: {
        Row: {
          id: string;
          seat: number;
          owner_id: string | null;
          gifted_by: string | null;
          reserved_for: string | null;
          status: 'active' | 'gift_pending';
          created_at: string;
          claimed_at: string | null;
        };
        Insert: {
          id?: string;
          seat: number;
          owner_id?: string | null;
          gifted_by?: string | null;
          reserved_for?: string | null;
          status?: 'active' | 'gift_pending';
          created_at?: string;
          claimed_at?: string | null;
        };
        Update: {
          seat?: number;
          owner_id?: string | null;
          gifted_by?: string | null;
          reserved_for?: string | null;
          status?: 'active' | 'gift_pending';
          claimed_at?: string | null;
        };
        Relationships: [];
      };
      crews: {
        Row: {
          id: string;
          name: string;
          color: string;
          flag: string;
          badge: string;
          emblem: string;
          leader_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          color?: string;
          flag?: string;
          badge?: string;
          emblem?: string;
          leader_id: string;
          created_at?: string;
        };
        Update: {
          name?: string;
          color?: string;
          flag?: string;
          badge?: string;
          emblem?: string;
          leader_id?: string;
        };
        Relationships: [];
      };
      crew_members: {
        Row: {
          crew_id: string;
          user_id: string;
          role: 'leader' | 'co_leader' | 'member';
          joined_at: string;
        };
        Insert: {
          crew_id: string;
          user_id: string;
          role?: 'leader' | 'co_leader' | 'member';
          joined_at?: string;
        };
        Update: {
          role?: 'leader' | 'co_leader' | 'member';
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          id: string;
          channel: 'global' | 'crew';
          crew_id: string | null;
          user_id: string;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          channel: 'global' | 'crew';
          crew_id?: string | null;
          user_id: string;
          body: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      crew_requests: {
        Row: {
          id: string;
          crew_id: string;
          requester_id: string;
          kind: 'seeds' | 'crops' | 'coins';
          crop: string | null;
          amount: number;
          fulfilled: number;
          status: 'open' | 'fulfilled' | 'cancelled';
          created_at: string;
          expires_at: string;
        };
        Insert: {
          id?: string;
          crew_id: string;
          requester_id: string;
          kind: 'seeds' | 'crops' | 'coins';
          crop?: string | null;
          amount: number;
          fulfilled?: number;
          status?: 'open' | 'fulfilled' | 'cancelled';
          created_at?: string;
          expires_at?: string;
        };
        Update: {
          fulfilled?: number;
          status?: 'open' | 'fulfilled' | 'cancelled';
        };
        Relationships: [];
      };
      crew_donations: {
        Row: {
          id: string;
          request_id: string;
          crew_id: string;
          donor_id: string;
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          crew_id: string;
          donor_id: string;
          amount: number;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      chat_reports: {
        Row: {
          id: string;
          reporter_id: string;
          message_id: string | null;
          reported_user_id: string;
          reason: string | null;
          status: 'open' | 'reviewed' | 'actioned';
          created_at: string;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          message_id?: string | null;
          reported_user_id: string;
          reason?: string | null;
          status?: 'open' | 'reviewed' | 'actioned';
          created_at?: string;
        };
        Update: {
          status?: 'open' | 'reviewed' | 'actioned';
        };
        Relationships: [];
      };
      chat_bans: {
        Row: {
          user_id: string;
          reason: string | null;
          banned_by: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          reason?: string | null;
          banned_by?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      chat_banned_words: {
        Row: { word: string };
        Insert: { word: string };
        Update: never;
        Relationships: [];
      };
      player_saves: {
        Row: {
          user_id: string;
          save: Json;
          save_version: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          save: Json;
          save_version?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          save?: Json;
          save_version?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      player_save_backups: {
        Row: {
          id: number;
          user_id: string;
          origin: 'local' | 'cloud';
          save: Json;
          created_at: string;
        };
        Insert: {
          id?: number;
          user_id: string;
          origin: 'local' | 'cloud';
          save: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      lookup_auth_email_for_username: {
        Args: { p_username: string };
        Returns: string;
      };
      search_players_by_nickname: {
        Args: { p_nickname: string };
        Returns: { user_id: string; nickname: string }[];
      };
      list_my_friends: {
        Args: Record<PropertyKey, never>;
        Returns: { user_id: string; nickname: string }[];
      };
      list_my_friend_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          request_id: string;
          direction: 'incoming' | 'outgoing';
          status: 'pending';
          user_id: string;
          nickname: string;
        }[];
      };
      list_my_blocked_players: {
        Args: Record<PropertyKey, never>;
        Returns: { user_id: string; nickname: string }[];
      };
      send_friend_request: {
        Args: { p_target_user_id: string };
        Returns: string;
      };
      accept_friend_request: {
        Args: { p_request_id: string };
        Returns: boolean;
      };
      decline_friend_request: {
        Args: { p_request_id: string };
        Returns: boolean;
      };
      remove_friend: {
        Args: { p_friend_id: string };
        Returns: boolean;
      };
      block_player: {
        Args: { p_blocked_user_id: string };
        Returns: boolean;
      };
      unblock_player: {
        Args: { p_blocked_user_id: string };
        Returns: boolean;
      };
      sync_player_save: {
        Args: { p_expected_save: Json | null; p_new_save: Json };
        Returns: boolean;
      };
      claim_new_year_reward: {
        Args: { p_expected_save: Json | null };
        Returns: Json | null;
      };
      list_my_friend_gifts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          gift_id: string;
          sender_nickname: string;
          coins: number;
          gems: number;
          seeds: Record<CropType, number>;
          message_id: string;
          sent_at: string;
        }[];
      };
      send_friend_gift: {
        Args: {
          p_recipient_id: string;
          p_coins: number;
          p_gems: number;
          p_seeds: Json;
          p_message_id: string;
          p_expected_save: Json;
        };
        Returns: string;
      };
      claim_friend_gift: {
        Args: { p_gift_id: string };
        Returns: {
          gift_id: string;
          sender_nickname: string;
          coins: number;
          gems: number;
          seeds: Record<CropType, number>;
          message_id: string;
          sent_at: string;
        }[];
      };
      acknowledge_friend_gift: {
        Args: { p_gift_id: string };
        Returns: boolean;
      };
      list_fireworks_seats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          seat: number;
          nickname: string | null;
          is_mine: boolean;
          is_reserved: boolean;
          is_reserved_for_me: boolean;
        }[];
      };
      list_my_fireworks_tickets: {
        Args: Record<PropertyKey, never>;
        Returns: { seat: number }[];
      };
      list_my_fireworks_gifts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          gift_id: string;
          sender_nickname: string;
          seat: number;
          sent_at: string;
        }[];
      };
      buy_fireworks_tickets: {
        Args: {
          p_seat_for_me: number | null;
          p_gift_seat: number | null;
          p_gift_recipient_id: string | null;
          p_expected_save: Json;
        };
        Returns: Json;
      };
      claim_fireworks_gift: {
        Args: { p_gift_id: string };
        Returns: number;
      };
      convert_local_tickets: {
        Args: { p_seats: number[]; p_expected_save: Json };
        Returns: Json;
      };
      get_guard_dog_status: {
        Args: { p_owner_id: string };
        Returns: Json;
      };
      get_friend_garden: {
        Args: { p_owner_id: string };
        Returns: Json;
      };
      feed_guard_dog: {
        Args: { p_expected_save: Json };
        Returns: Json;
      };
      collect_friend_crop: {
        Args: { p_owner_id: string; p_plot_key: string; p_expected_save: Json };
        Returns: Json;
      };
      list_my_guard_dog_notices: {
        Args: Record<PropertyKey, never>;
        Returns: {
          notice_id: number;
          visitor_nickname: string;
          crop: string;
          plot_key: string;
          collected_at: string;
        }[];
      };
      acknowledge_guard_dog_notices: {
        Args: { p_notice_ids: number[] };
        Returns: number;
      };
      create_crew: {
        Args: { p_name: string; p_color: string; p_flag: string | null; p_badge: string | null; p_emblem: string };
        Returns: string;
      };
      join_crew: {
        Args: { p_crew_id: string };
        Returns: boolean;
      };
      leave_crew: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      update_crew: {
        Args: { p_name: string; p_color: string; p_flag: string | null; p_badge: string | null; p_emblem: string };
        Returns: boolean;
      };
      set_crew_member_role: {
        Args: { p_user_id: string; p_role: string };
        Returns: boolean;
      };
      list_crews: {
        Args: Record<PropertyKey, never>;
        Returns: {
          crew_id: string;
          name: string;
          color: string;
          flag: string;
          badge: string;
          emblem: string;
          member_count: number;
          leader_nickname: string;
        }[];
      };
      get_my_crew: {
        Args: Record<PropertyKey, never>;
        Returns: {
          crew_id: string;
          name: string;
          color: string;
          flag: string;
          badge: string;
          emblem: string;
          my_role: 'leader' | 'co_leader' | 'member';
          joined_at: string;
          member_count: number;
        }[];
      };
      get_crew_members: {
        Args: { p_crew_id: string };
        Returns: {
          user_id: string;
          nickname: string;
          role: 'leader' | 'co_leader' | 'member';
          joined_at: string;
        }[];
      };
      get_player_nicknames: {
        Args: { p_user_ids: string[] };
        Returns: { user_id: string; nickname: string }[];
      };
      post_chat_message: {
        Args: { p_channel: string; p_crew_id: string | null; p_body: string };
        Returns: string;
      };
      report_chat_message: {
        Args: { p_message_id: string; p_reason: string };
        Returns: string;
      };
      create_crew_request: {
        Args: { p_kind: string; p_crop: string | null; p_amount: number };
        Returns: string;
      };
      cancel_crew_request: {
        Args: { p_request_id: string };
        Returns: boolean;
      };
      donate_to_request: {
        Args: { p_request_id: string; p_amount: number };
        Returns: Json;
      };
      admin_list_reports: {
        Args: Record<PropertyKey, never>;
        Returns: {
          report_id: string;
          reporter_nickname: string;
          reported_nickname: string;
          reported_user_id: string;
          message_id: string | null;
          message_body: string | null;
          reason: string | null;
          status: string;
          created_at: string;
        }[];
      };
      admin_resolve_report: {
        Args: { p_report_id: string; p_action: string };
        Returns: boolean;
      };
      admin_ban_user: {
        Args: { p_user_id: string; p_reason: string };
        Returns: boolean;
      };
      admin_unban_user: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      get_server_status: {
        Args: Record<PropertyKey, never>;
        Returns: { server_time: string; maintenance: boolean }[];
      };
      star_pass_get_state: {
        Args: { p_expected_save?: Json | null };
        Returns: Json;
      };
      star_pass_mark_seen: {
        Args: { p_kind: string; p_expected_save?: Json | null };
        Returns: Json;
      };
      star_pass_buy: {
        Args: { p_tier: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_buy_level: {
        Args: { p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_claim: {
        Args: { p_level: number; p_track: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_claim_all: {
        Args: { p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_claim_task: {
        Args: { p_task_key: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_refresh_task: {
        Args: { p_task_key: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_buy_shop: {
        Args: { p_item_id: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_claim_growth: {
        Args: { p_level: number; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_record_action: {
        Args: { p_action: string; p_count: number; p_expected_save?: Json | null };
        Returns: Json;
      };
      star_pass_equip_frame: {
        Args: { p_frame_id: string | null; p_expected_save?: Json | null };
        Returns: Json;
      };
      star_pass_gift: {
        Args: { p_recipient_id: string; p_tier: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_list_gifts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          gift_id: string;
          sender_nickname: string;
          tier: 'star' | 'premium';
          week_id: string;
          sent_at: string;
        }[];
      };
      star_pass_claim_gift: {
        Args: { p_gift_id: string; p_expected_save: Json | null };
        Returns: Json;
      };
      star_pass_leaderboard: {
        Args: { p_week_id: string };
        Returns: { user_id: string; nickname: string; points: number }[];
      };
      hero_draw_info: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      hero_draw_buy_tickets: {
        Args: { p_request_id: string; p_bundle: number };
        Returns: Json;
      };
      hero_draw: {
        Args: { p_request_id: string; p_draw_count: number };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
