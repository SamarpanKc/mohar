export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Functions: {
      // sync_open_dataset and sync_apply are blocked on the server and left out here: nothing may upload payments.
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
    };
    Tables: {
      /** Read only: the currency of an account's old copy. */
      sync_datasets: {
        Row: { user_id: string; currency: string };
        Insert: { user_id: never; currency: never };
        Update: { user_id?: never; currency?: never };
      };
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          currency: string;
          calendar: string;
          birth_date: string | null;
          life_stage: string | null;
          goal: string | null;
          money_kinds: string[] | null;
          income_band: string | null;
          profession: string | null;
          profession_other: string | null;
          about_answered_at: string | null;
          monthly_limit: number | null;
          monthly_limit_at: string | null;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          currency?: string;
          calendar?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          currency?: string;
          calendar?: string;
          birth_date?: string | null;
          life_stage?: string | null;
          goal?: string | null;
          money_kinds?: string[] | null;
          income_band?: string | null;
          profession?: string | null;
          profession_other?: string | null;
          about_answered_at?: string | null;
          monthly_limit?: number | null;
          monthly_limit_at?: string | null;
          updated_at?: string;
        };
      };
      accounts: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          kind: 'bank' | 'wallet' | 'cash' | 'card';
          institution: string | null;
          last4: string | null;
          aliases: Json;
          opening_balance: number;
          balance_as_of: string | null;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          kind: 'bank' | 'wallet' | 'cash' | 'card';
          institution?: string | null;
          last4?: string | null;
          aliases?: Json;
          opening_balance?: number;
          balance_as_of?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          kind?: 'bank' | 'wallet' | 'cash' | 'card';
          institution?: string | null;
          last4?: string | null;
          aliases?: Json;
          opening_balance?: number;
          balance_as_of?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
      counterparties: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          kind: 'person' | 'merchant' | 'employer' | 'other';
          phone: string | null;
          aliases: string[];
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          kind?: 'person' | 'merchant' | 'employer' | 'other';
          phone?: string | null;
          aliases?: string[];
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          kind?: 'person' | 'merchant' | 'employer' | 'other';
          phone?: string | null;
          aliases?: string[];
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
      categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          direction: 'in' | 'out' | 'transfer';
          excluded_from_spending: boolean;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          icon?: string;
          direction?: 'in' | 'out' | 'transfer';
          excluded_from_spending?: boolean;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          icon?: string;
          direction?: 'in' | 'out' | 'transfer';
          excluded_from_spending?: boolean;
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          account_id: string | null;
          to_account_id: string | null;
          direction: 'in' | 'out' | 'transfer';
          amount: number;
          occurred_at: string;
          counterparty_id: string | null;
          category_id: string | null;
          note: string | null;
          source: 'manual' | 'sms' | 'notification' | 'import';
          source_key: string | null;
          balance_after: number | null;
          needs_review: boolean;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          account_id?: string | null;
          to_account_id?: string | null;
          direction: 'in' | 'out' | 'transfer';
          amount: number;
          occurred_at: string;
          counterparty_id?: string | null;
          category_id?: string | null;
          note?: string | null;
          source?: 'manual' | 'sms' | 'notification' | 'import';
          source_key?: string | null;
          balance_after?: number | null;
          needs_review?: boolean;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          account_id?: string | null;
          to_account_id?: string | null;
          direction?: 'in' | 'out' | 'transfer';
          amount?: number;
          occurred_at?: string;
          counterparty_id?: string | null;
          category_id?: string | null;
          note?: string | null;
          source?: 'manual' | 'sms' | 'notification' | 'import';
          source_key?: string | null;
          balance_after?: number | null;
          needs_review?: boolean;
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
      ledger_entries: {
        Row: {
          id: string;
          user_id: string;
          counterparty_id: string;
          transaction_id: string | null;
          amount: number;
          kind: 'lent' | 'borrowed' | 'repayment' | 'split' | 'adjustment';
          occurred_at: string;
          due_on: string | null;
          note: string | null;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          counterparty_id: string;
          transaction_id?: string | null;
          amount: number;
          kind: 'lent' | 'borrowed' | 'repayment' | 'split' | 'adjustment';
          occurred_at: string;
          due_on?: string | null;
          note?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          counterparty_id?: string;
          transaction_id?: string | null;
          amount?: number;
          kind?: 'lent' | 'borrowed' | 'repayment' | 'split' | 'adjustment';
          occurred_at?: string;
          due_on?: string | null;
          note?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
      category_rules: {
        Row: {
          id: string;
          user_id: string;
          key: string;
          category_id: string | null;
          hits: number;
          overrides: number;
          last_used: string | null;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          key: string;
          category_id?: string | null;
          hits?: number;
          overrides?: number;
          last_used?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          key?: string;
          category_id?: string | null;
          hits?: number;
          overrides?: number;
          last_used?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
    };
  };
};

/** Complete structural metadata required by the Supabase client. */
export type BackendDatabase = {
 public: {
  Tables: { [K in keyof Database['public']['Tables']]: Database['public']['Tables'][K] & { Relationships: [] } };
  Views: {};
  Functions: Database['public']['Functions'];
 };
};
