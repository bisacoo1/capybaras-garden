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
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          username?: string | null;
          nickname: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          username?: string | null;
          nickname?: string;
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
      list_my_friend_gifts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          gift_id: string;
          sender_nickname: string;
          coins: number;
          gems: number;
          seeds: { carrot: number; daisy: number; strawberry: number; sunflower: number };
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
          seeds: { carrot: number; daisy: number; strawberry: number; sunflower: number };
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
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
