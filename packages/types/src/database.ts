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
      audit_events: {
        Row: {
          action: string;
          actor_id: string | null;
          id: number;
          metadata: NonNullable<Json>;
          occurred_at: string;
          request_id: string | null;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          id?: never;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          request_id?: string | null;
          target_id: string;
          target_type: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          id?: never;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          request_id?: string | null;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [];
      };
      breeds: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      chick_purchases: {
        Row: {
          created_by: string;
          flock_id: string;
          id: string;
          purchase_cost: number;
          purchased_on: string;
          submission_id: string;
          supplier_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          flock_id: string;
          id?: string;
          purchase_cost: number;
          purchased_on: string;
          submission_id: string;
          supplier_id: string;
        };
        Update: {
          created_by?: string;
          flock_id?: string;
          id?: string;
          purchase_cost?: number;
          purchased_on?: string;
          submission_id?: string;
          supplier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chick_purchases_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chick_purchases_flock_id_fkey';
            columns: ['flock_id'];
            isOneToOne: true;
            referencedRelation: 'flocks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chick_purchases_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      cold_storage_locations: {
        Row: {
          id: string;
          is_active: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_active?: boolean;
          name: string;
        };
        Update: {
          id?: string;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      customer_payments: {
        Row: {
          amount: number;
          created_by: string;
          id: string;
          paid_on: string;
          sale_id: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_by: string;
          id?: string;
          paid_on: string;
          sale_id: string;
          submission_id: string;
        };
        Update: {
          amount?: number;
          created_by?: string;
          id?: string;
          paid_on?: string;
          sale_id?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_payments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'customer_sales';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'egg_sale_history';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'feed_sale_history';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_sales: {
        Row: {
          created_by: string;
          customer_id: string;
          due_on: string;
          id: string;
          payment_terms: string;
          sold_on: string;
          submission_id: string;
          total_amount: number;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          customer_id: string;
          due_on: string;
          id?: string;
          payment_terms: string;
          sold_on: string;
          submission_id: string;
          total_amount: number;
        };
        Update: {
          created_by?: string;
          customer_id?: string;
          due_on?: string;
          id?: string;
          payment_terms?: string;
          sold_on?: string;
          submission_id?: string;
          total_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_sales_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_sales_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      customers: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      egg_collections: {
        Row: {
          collection_date: string;
          cracked_egg_count: number;
          created_by: string;
          dirty_egg_count: number;
          flock_id: string | null;
          good_egg_count: number;
          grade_id: string;
          id: string;
          shed_id: string;
          shift: string;
          submission_id: string;
          total_egg_count: number | null;
        };
        ComputedFields: never;
        Insert: {
          collection_date: string;
          cracked_egg_count: number;
          created_by: string;
          dirty_egg_count: number;
          flock_id?: string | null;
          good_egg_count: number;
          grade_id: string;
          id?: string;
          shed_id: string;
          shift: string;
          submission_id: string;
          total_egg_count?: never;
        };
        Update: {
          collection_date?: string;
          cracked_egg_count?: number;
          created_by?: string;
          dirty_egg_count?: number;
          flock_id?: string | null;
          good_egg_count?: number;
          grade_id?: string;
          id?: string;
          shed_id?: string;
          shift?: string;
          submission_id?: string;
          total_egg_count?: never;
        };
        Relationships: [
          {
            foreignKeyName: 'egg_collections_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_collections_flock_id_shed_id_fkey';
            columns: ['flock_id', 'shed_id'];
            isOneToOne: false;
            referencedRelation: 'flock_placements';
            referencedColumns: ['flock_id', 'shed_id'];
          },
          {
            foreignKeyName: 'egg_collections_grade_id_fkey';
            columns: ['grade_id'];
            isOneToOne: false;
            referencedRelation: 'egg_grades';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_collections_shed_id_fkey';
            columns: ['shed_id'];
            isOneToOne: false;
            referencedRelation: 'sheds';
            referencedColumns: ['id'];
          },
        ];
      };
      egg_grades: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      egg_purchases: {
        Row: {
          created_by: string;
          egg_count: number;
          grade_id: string;
          id: string;
          purchase_cost: number;
          purchased_on: string;
          source_name: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          egg_count: number;
          grade_id: string;
          id?: string;
          purchase_cost: number;
          purchased_on: string;
          source_name: string;
          submission_id: string;
        };
        Update: {
          created_by?: string;
          egg_count?: number;
          grade_id?: string;
          id?: string;
          purchase_cost?: number;
          purchased_on?: string;
          source_name?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'egg_purchases_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_purchases_grade_id_fkey';
            columns: ['grade_id'];
            isOneToOne: false;
            referencedRelation: 'egg_grades';
            referencedColumns: ['id'];
          },
        ];
      };
      egg_sales: {
        Row: {
          egg_count: number;
          grade_id: string;
          paper_tray_count: number;
          plastic_tray_count: number;
          sale_id: string;
          unit_price: number;
        };
        ComputedFields: never;
        Insert: {
          egg_count: number;
          grade_id: string;
          paper_tray_count?: number;
          plastic_tray_count?: number;
          sale_id: string;
          unit_price: number;
        };
        Update: {
          egg_count?: number;
          grade_id?: string;
          paper_tray_count?: number;
          plastic_tray_count?: number;
          sale_id?: string;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'egg_sales_grade_id_fkey';
            columns: ['grade_id'];
            isOneToOne: false;
            referencedRelation: 'egg_grades';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_sales_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'customer_sales';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_sales_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'egg_sale_history';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_sales_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'feed_sale_history';
            referencedColumns: ['id'];
          },
        ];
      };
      egg_stock_settings: {
        Row: {
          include_dirty: boolean;
          singleton: boolean;
        };
        ComputedFields: never;
        Insert: {
          include_dirty?: boolean;
          singleton?: boolean;
        };
        Update: {
          include_dirty?: boolean;
          singleton?: boolean;
        };
        Relationships: [];
      };
      egg_storage_movements: {
        Row: {
          created_by: string;
          direction: string;
          dirty_count: number;
          dirty_only: boolean;
          egg_count: number;
          farm_count: number;
          grade_id: string;
          id: string;
          location_id: string;
          moved_on: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          direction: string;
          dirty_count?: number;
          dirty_only: boolean;
          egg_count: number;
          farm_count?: number;
          grade_id: string;
          id?: string;
          location_id: string;
          moved_on: string;
          submission_id: string;
        };
        Update: {
          created_by?: string;
          direction?: string;
          dirty_count?: number;
          dirty_only?: boolean;
          egg_count?: number;
          farm_count?: number;
          grade_id?: string;
          id?: string;
          location_id?: string;
          moved_on?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'egg_storage_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_storage_movements_grade_id_fkey';
            columns: ['grade_id'];
            isOneToOne: false;
            referencedRelation: 'egg_grades';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'egg_storage_movements_location_id_fkey';
            columns: ['location_id'];
            isOneToOne: false;
            referencedRelation: 'cold_storage_locations';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_categories: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          amount: number;
          category_id: string;
          created_by: string;
          expense_date: string;
          id: string;
          payment_method: string;
          remarks: string | null;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          category_id: string;
          created_by: string;
          expense_date: string;
          id?: string;
          payment_method: string;
          remarks?: string | null;
          submission_id: string;
        };
        Update: {
          amount?: number;
          category_id?: string;
          created_by?: string;
          expense_date?: string;
          id?: string;
          payment_method?: string;
          remarks?: string | null;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'expense_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      feed_batches: {
        Row: {
          created_by: string;
          formula_version_id: string;
          id: string;
          ingredient_cost: number;
          ingredient_snapshot: NonNullable<Json>;
          produced_kg: number;
          produced_on: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          formula_version_id: string;
          id?: string;
          ingredient_cost?: number;
          ingredient_snapshot?: NonNullable<Json>;
          produced_kg: number;
          produced_on: string;
          submission_id: string;
        };
        Update: {
          created_by?: string;
          formula_version_id?: string;
          id?: string;
          ingredient_cost?: number;
          ingredient_snapshot?: NonNullable<Json>;
          produced_kg?: number;
          produced_on?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feed_batches_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_batches_formula_version_id_fkey';
            columns: ['formula_version_id'];
            isOneToOne: false;
            referencedRelation: 'feed_formula_history';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_batches_formula_version_id_fkey';
            columns: ['formula_version_id'];
            isOneToOne: false;
            referencedRelation: 'feed_formula_versions';
            referencedColumns: ['id'];
          },
        ];
      };
      feed_formula_versions: {
        Row: {
          basis_kg: number;
          composition: NonNullable<Json>;
          created_by: string;
          formula_id: string;
          id: string;
          submission_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          basis_kg: number;
          composition: NonNullable<Json>;
          created_by: string;
          formula_id: string;
          id?: string;
          submission_id: string;
          version: number;
        };
        Update: {
          basis_kg?: number;
          composition?: NonNullable<Json>;
          created_by?: string;
          formula_id?: string;
          id?: string;
          submission_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'feed_formula_versions_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_formula_versions_formula_id_fkey';
            columns: ['formula_id'];
            isOneToOne: false;
            referencedRelation: 'feed_formulas';
            referencedColumns: ['id'];
          },
        ];
      };
      feed_formulas: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      feed_ingredients: {
        Row: {
          id: string;
          low_stock_kg: number | null;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          low_stock_kg?: number | null;
          name: string;
        };
        Update: {
          id?: string;
          low_stock_kg?: number | null;
          name?: string;
        };
        Relationships: [];
      };
      feed_sales: {
        Row: {
          formula_id: string;
          quantity_kg: number;
          sale_id: string;
          unit_price: number;
        };
        ComputedFields: never;
        Insert: {
          formula_id: string;
          quantity_kg: number;
          sale_id: string;
          unit_price: number;
        };
        Update: {
          formula_id?: string;
          quantity_kg?: number;
          sale_id?: string;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'feed_sales_formula_id_fkey';
            columns: ['formula_id'];
            isOneToOne: false;
            referencedRelation: 'feed_formulas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_sales_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'customer_sales';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_sales_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'egg_sale_history';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_sales_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'feed_sale_history';
            referencedColumns: ['id'];
          },
        ];
      };
      feed_shed_movements: {
        Row: {
          created_by: string;
          direction: string;
          formula_id: string;
          id: string;
          moved_on: string;
          quantity_kg: number;
          shed_id: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          direction: string;
          formula_id: string;
          id?: string;
          moved_on: string;
          quantity_kg: number;
          shed_id: string;
          submission_id: string;
        };
        Update: {
          created_by?: string;
          direction?: string;
          formula_id?: string;
          id?: string;
          moved_on?: string;
          quantity_kg?: number;
          shed_id?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feed_shed_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_shed_movements_formula_id_fkey';
            columns: ['formula_id'];
            isOneToOne: false;
            referencedRelation: 'feed_formulas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feed_shed_movements_shed_id_fkey';
            columns: ['shed_id'];
            isOneToOne: false;
            referencedRelation: 'sheds';
            referencedColumns: ['id'];
          },
        ];
      };
      flock_mortality: {
        Row: {
          bird_count: number;
          corrected_bird_count: number | null;
          correction_version: number;
          created_at: string;
          created_by: string;
          flock_id: string;
          id: string;
          recorded_date: string;
          remarks: string | null;
          shed_id: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          bird_count: number;
          corrected_bird_count?: number | null;
          correction_version?: number;
          created_at?: string;
          created_by: string;
          flock_id: string;
          id?: string;
          recorded_date: string;
          remarks?: string | null;
          shed_id: string;
          submission_id: string;
        };
        Update: {
          bird_count?: number;
          corrected_bird_count?: number | null;
          correction_version?: number;
          created_at?: string;
          created_by?: string;
          flock_id?: string;
          id?: string;
          recorded_date?: string;
          remarks?: string | null;
          shed_id?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flock_mortality_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flock_mortality_flock_id_shed_id_fkey';
            columns: ['flock_id', 'shed_id'];
            isOneToOne: false;
            referencedRelation: 'flock_placements';
            referencedColumns: ['flock_id', 'shed_id'];
          },
        ];
      };
      flock_movements: {
        Row: {
          bird_count: number;
          created_by: string;
          destination_shed_id: string;
          flock_id: string;
          id: string;
          movement_date: string;
          source_shed_id: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          bird_count: number;
          created_by: string;
          destination_shed_id: string;
          flock_id: string;
          id?: string;
          movement_date: string;
          source_shed_id: string;
          submission_id: string;
        };
        Update: {
          bird_count?: number;
          created_by?: string;
          destination_shed_id?: string;
          flock_id?: string;
          id?: string;
          movement_date?: string;
          source_shed_id?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flock_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flock_movements_destination_shed_id_fkey';
            columns: ['destination_shed_id'];
            isOneToOne: false;
            referencedRelation: 'sheds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flock_movements_flock_id_fkey';
            columns: ['flock_id'];
            isOneToOne: false;
            referencedRelation: 'flocks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flock_movements_source_shed_id_fkey';
            columns: ['source_shed_id'];
            isOneToOne: false;
            referencedRelation: 'sheds';
            referencedColumns: ['id'];
          },
        ];
      };
      flock_placements: {
        Row: {
          bird_count: number;
          flock_id: string;
          live_bird_count: number;
          shed_id: string;
        };
        ComputedFields: never;
        Insert: {
          bird_count: number;
          flock_id: string;
          live_bird_count: number;
          shed_id: string;
        };
        Update: {
          bird_count?: number;
          flock_id?: string;
          live_bird_count?: number;
          shed_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flock_placements_flock_id_fkey';
            columns: ['flock_id'];
            isOneToOne: false;
            referencedRelation: 'flocks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flock_placements_shed_id_fkey';
            columns: ['shed_id'];
            isOneToOne: false;
            referencedRelation: 'sheds';
            referencedColumns: ['id'];
          },
        ];
      };
      flock_stages: {
        Row: {
          created_by: string;
          flock_id: string;
          id: string;
          recorded_at: string;
          stage: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          flock_id: string;
          id?: string;
          recorded_at?: string;
          stage: string;
          submission_id: string;
        };
        Update: {
          created_by?: string;
          flock_id?: string;
          id?: string;
          recorded_at?: string;
          stage?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flock_stages_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flock_stages_flock_id_fkey';
            columns: ['flock_id'];
            isOneToOne: false;
            referencedRelation: 'flocks';
            referencedColumns: ['id'];
          },
        ];
      };
      flocks: {
        Row: {
          age_at_arrival: number;
          age_unit: string;
          arrival_date: string;
          batch_code: string;
          birds_housed: number;
          breed_id: string;
          created_by: string;
          id: string;
          initial_stage: string | null;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          age_at_arrival: number;
          age_unit: string;
          arrival_date: string;
          batch_code: string;
          birds_housed: number;
          breed_id: string;
          created_by: string;
          id?: string;
          initial_stage?: string | null;
          submission_id: string;
        };
        Update: {
          age_at_arrival?: number;
          age_unit?: string;
          arrival_date?: string;
          batch_code?: string;
          birds_housed?: number;
          breed_id?: string;
          created_by?: string;
          id?: string;
          initial_stage?: string | null;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flocks_breed_id_fkey';
            columns: ['breed_id'];
            isOneToOne: false;
            referencedRelation: 'breeds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flocks_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ingredient_purchases: {
        Row: {
          created_by: string;
          id: string;
          ingredient_id: string;
          purchase_cost: number;
          purchased_on: string;
          quantity_kg: number;
          submission_id: string;
          supplier_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          id?: string;
          ingredient_id: string;
          purchase_cost: number;
          purchased_on: string;
          quantity_kg: number;
          submission_id: string;
          supplier_id: string;
        };
        Update: {
          created_by?: string;
          id?: string;
          ingredient_id?: string;
          purchase_cost?: number;
          purchased_on?: string;
          quantity_kg?: number;
          submission_id?: string;
          supplier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ingredient_purchases_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ingredient_purchases_ingredient_id_fkey';
            columns: ['ingredient_id'];
            isOneToOne: false;
            referencedRelation: 'feed_ingredient_stock';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ingredient_purchases_ingredient_id_fkey';
            columns: ['ingredient_id'];
            isOneToOne: false;
            referencedRelation: 'feed_ingredients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ingredient_purchases_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      medicine_purchases: {
        Row: {
          created_by: string;
          id: string;
          medicine_id: string | null;
          purchase_cost: number;
          purchased_on: string;
          quantity: number | null;
          submission_id: string;
          supplier_id: string;
          vaccine_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          id?: string;
          medicine_id?: string | null;
          purchase_cost: number;
          purchased_on: string;
          quantity?: number | null;
          submission_id: string;
          supplier_id: string;
          vaccine_id?: string | null;
        };
        Update: {
          created_by?: string;
          id?: string;
          medicine_id?: string | null;
          purchase_cost?: number;
          purchased_on?: string;
          quantity?: number | null;
          submission_id?: string;
          supplier_id?: string;
          vaccine_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'medicine_purchases_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'medicine_purchases_medicine_id_fkey';
            columns: ['medicine_id'];
            isOneToOne: false;
            referencedRelation: 'medicines';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'medicine_purchases_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'medicine_purchases_vaccine_id_fkey';
            columns: ['vaccine_id'];
            isOneToOne: false;
            referencedRelation: 'vaccines';
            referencedColumns: ['id'];
          },
        ];
      };
      medicines: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      paper_tray_purchases: {
        Row: {
          created_by: string;
          id: string;
          purchase_cost: number;
          purchased_on: string;
          quantity: number;
          submission_id: string;
          supplier_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          id?: string;
          purchase_cost: number;
          purchased_on: string;
          quantity: number;
          submission_id: string;
          supplier_id: string;
        };
        Update: {
          created_by?: string;
          id?: string;
          purchase_cost?: number;
          purchased_on?: string;
          quantity?: number;
          submission_id?: string;
          supplier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'paper_tray_purchases_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'paper_tray_purchases_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      permissions: {
        Row: {
          code: string;
          created_at: string;
          description: string;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      plastic_tray_activity: {
        Row: {
          created_by: string;
          customer_id: string;
          id: string;
          kind: string;
          quantity: number;
          recorded_on: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          customer_id: string;
          id?: string;
          kind: string;
          quantity: number;
          recorded_on: string;
          submission_id: string;
        };
        Update: {
          created_by?: string;
          customer_id?: string;
          id?: string;
          kind?: string;
          quantity?: number;
          recorded_on?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'plastic_tray_activity_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'plastic_tray_activity_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          is_active: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          permission_id: string;
          role_id: string;
        };
        ComputedFields: never;
        Insert: {
          permission_id: string;
          role_id: string;
        };
        Update: {
          permission_id?: string;
          role_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'role_permissions_permission_id_fkey';
            columns: ['permission_id'];
            isOneToOne: false;
            referencedRelation: 'permissions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'role_permissions_role_id_fkey';
            columns: ['role_id'];
            isOneToOne: false;
            referencedRelation: 'roles';
            referencedColumns: ['id'];
          },
        ];
      };
      roles: {
        Row: {
          code: string;
          created_at: string;
          description: string;
          id: string;
          is_system: boolean;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_system?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string;
          id?: string;
          is_system?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      sheds: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      suppliers: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          assigned_at: string;
          assigned_by: string | null;
          role_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by?: string | null;
          role_id: string;
          user_id: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string | null;
          role_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_roles_role_id_fkey';
            columns: ['role_id'];
            isOneToOne: false;
            referencedRelation: 'roles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_roles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      vaccinations: {
        Row: {
          created_by: string;
          flock_id: string | null;
          id: string;
          remarks: string | null;
          schedule_id: string | null;
          shed_id: string | null;
          submission_id: string;
          vaccination_date: string;
          vaccine_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          flock_id?: string | null;
          id?: string;
          remarks?: string | null;
          schedule_id?: string | null;
          shed_id?: string | null;
          submission_id: string;
          vaccination_date: string;
          vaccine_id: string;
        };
        Update: {
          created_by?: string;
          flock_id?: string | null;
          id?: string;
          remarks?: string | null;
          schedule_id?: string | null;
          shed_id?: string | null;
          submission_id?: string;
          vaccination_date?: string;
          vaccine_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vaccinations_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vaccinations_flock_id_fkey';
            columns: ['flock_id'];
            isOneToOne: false;
            referencedRelation: 'flocks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vaccinations_flock_id_shed_id_fkey';
            columns: ['flock_id', 'shed_id'];
            isOneToOne: false;
            referencedRelation: 'flock_placements';
            referencedColumns: ['flock_id', 'shed_id'];
          },
          {
            foreignKeyName: 'vaccinations_schedule_id_fkey';
            columns: ['schedule_id'];
            isOneToOne: false;
            referencedRelation: 'vaccine_schedules';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vaccinations_shed_id_fkey';
            columns: ['shed_id'];
            isOneToOne: false;
            referencedRelation: 'sheds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vaccinations_vaccine_id_fkey';
            columns: ['vaccine_id'];
            isOneToOne: false;
            referencedRelation: 'vaccines';
            referencedColumns: ['id'];
          },
        ];
      };
      vaccine_reminder_recipients: {
        Row: {
          profile_id: string;
          schedule_id: string;
        };
        ComputedFields: never;
        Insert: {
          profile_id: string;
          schedule_id: string;
        };
        Update: {
          profile_id?: string;
          schedule_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vaccine_reminder_recipients_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vaccine_reminder_recipients_schedule_id_fkey';
            columns: ['schedule_id'];
            isOneToOne: false;
            referencedRelation: 'vaccine_schedules';
            referencedColumns: ['id'];
          },
        ];
      };
      vaccine_schedules: {
        Row: {
          age_days: number;
          dose_label: string;
          id: string;
          reminder_days: number | null;
          vaccine_id: string;
        };
        ComputedFields: never;
        Insert: {
          age_days: number;
          dose_label: string;
          id?: string;
          reminder_days?: number | null;
          vaccine_id: string;
        };
        Update: {
          age_days?: number;
          dose_label?: string;
          id?: string;
          reminder_days?: number | null;
          vaccine_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vaccine_schedules_vaccine_id_fkey';
            columns: ['vaccine_id'];
            isOneToOne: false;
            referencedRelation: 'vaccines';
            referencedColumns: ['id'];
          },
        ];
      };
      vaccines: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      customer_payment_history: {
        Row: {
          amount: string | null;
          customer_name: string;
          id: string;
          paid_on: string;
          sale_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'customer_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'customer_sales';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'egg_sale_history';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'feed_sale_history';
            referencedColumns: ['id'];
          },
        ];
      };
      egg_purchase_history: {
        Row: {
          egg_count: number;
          grade_id: string;
          id: string;
          purchase_cost: string | null;
          purchased_on: string;
          source_name: string;
        };
        ComputedFields: never;
        Insert: {
          egg_count?: number | null;
          grade_id?: string | null;
          id?: string | null;
          purchase_cost?: never;
          purchased_on?: string | null;
          source_name?: string | null;
        };
        Update: {
          egg_count?: number | null;
          grade_id?: string | null;
          id?: string | null;
          purchase_cost?: never;
          purchased_on?: string | null;
          source_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'egg_purchases_grade_id_fkey';
            columns: ['grade_id'];
            isOneToOne: false;
            referencedRelation: 'egg_grades';
            referencedColumns: ['id'];
          },
        ];
      };
      egg_sale_history: {
        Row: {
          customer_name: string;
          due_on: string;
          egg_count: number;
          grade_name: string;
          id: string;
          paper_tray_count: number;
          payment_terms: string;
          plastic_tray_count: number;
          sold_on: string;
          total_amount: string | null;
          tray_count: number | null;
          tray_type: string | null;
          unit_price: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      expense_history: {
        Row: {
          amount: string | null;
          category: string;
          expense_date: string;
          id: string;
          payment_method: string;
          remarks: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      feed_batch_history: {
        Row: {
          cost_per_kg: string | null;
          id: string;
          ingredient_cost: string | null;
          ingredient_snapshot: Json | null;
          name: string;
          produced_kg: string | null;
          produced_on: string;
          version: number;
        };
        ComputedFields: never;
        Relationships: [];
      };
      feed_formula_history: {
        Row: {
          basis_kg: string | null;
          composition: NonNullable<Json>;
          id: string;
          name: string;
          version: number;
        };
        ComputedFields: never;
        Relationships: [];
      };
      feed_ingredient_stock: {
        Row: {
          id: string;
          low_stock: boolean | null;
          low_stock_kg: string | null;
          name: string;
          quantity_kg: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      feed_sale_history: {
        Row: {
          customer_name: string;
          due_on: string;
          formula_name: string;
          id: string;
          payment_terms: string;
          quantity_kg: string | null;
          sold_on: string;
          total_amount: string | null;
          unit_price: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      feed_shed_history: {
        Row: {
          direction: string;
          formula_name: string;
          id: string;
          moved_on: string;
          quantity_kg: string | null;
          shed_name: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      feed_shed_summary: {
        Row: {
          formula_id: string;
          formula_name: string;
          net_transferred_kg: string | null;
          returned_kg: string | null;
          shed_id: string;
          shed_name: string;
          transferred_kg: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      finished_feed_stock: {
        Row: {
          id: string | null;
          name: string | null;
          quantity_kg: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      ingredient_purchase_history: {
        Row: {
          id: string;
          ingredient: string;
          purchase_cost: string | null;
          purchased_on: string;
          quantity_kg: string | null;
          supplier: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      medicine_purchase_history: {
        Row: {
          id: string;
          item_name: string | null;
          item_type: string | null;
          purchase_cost: string | null;
          purchased_on: string;
          quantity: string | null;
          supplier_name: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      paper_tray_purchase_history: {
        Row: {
          id: string;
          purchase_cost: string | null;
          purchased_on: string;
          quantity: number;
          supplier_name: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      plastic_tray_history: {
        Row: {
          customer_name: string;
          id: string;
          kind: string;
          quantity: number;
          recorded_on: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      spending_report_entries: {
        Row: {
          amount: string | null;
          category_key: string | null;
          category_name: string | null;
          description: string | null;
          entry_date: string | null;
          payment_method: string | null;
          quantity: string | null;
          record_id: string | null;
          record_type: string | null;
          remarks: string | null;
          supplier: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      active_permissions: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      admin_delete_role: { Args: { p_role_id: string }; Returns: undefined };
      admin_record_user_invite: {
        Args: {
          p_request_id: string;
          p_target_email: string;
          p_target_user_id: string;
        };
        Returns: undefined;
      };
      admin_set_user_active: {
        Args: { p_is_active: boolean; p_target_user_id: string };
        Returns: undefined;
      };
      admin_set_user_roles: {
        Args: { p_role_ids: string[]; p_target_user_id: string };
        Returns: undefined;
      };
      admin_upsert_role: {
        Args: {
          p_code: string;
          p_description: string;
          p_name: string;
          p_permission_ids: string[];
          p_role_id: string;
        };
        Returns: string;
      };
      administrative_auth_users_page: {
        Args: { p_limit: number; p_offset: number };
        Returns: Json;
      };
      assert_active_admin_permission: {
        Args: { p_permission_code: string };
        Returns: undefined;
      };
      assert_active_admin_remains: {
        Args: { error_message: string };
        Returns: undefined;
      };
      correct_flock_mortality: {
        Args: {
          p_bird_count: number;
          p_expected_version: number;
          p_flock_id: string;
          p_mortality_id: string;
          p_reason: string;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      create_customer: {
        Args: { p_name: string; p_request_id: string };
        Returns: string;
      };
      create_expense_category: {
        Args: { p_name: string; p_request_id: string };
        Returns: string;
      };
      create_medicine: {
        Args: { p_name: string; p_request_id: string };
        Returns: string;
      };
      create_vaccine: {
        Args: { p_name: string; p_request_id: string };
        Returns: string;
      };
      create_vaccine_schedule: {
        Args: {
          p_age_days: number;
          p_dose_label: string;
          p_request_id: string;
          p_vaccine_id: string;
        };
        Returns: string;
      };
      get_assigned_role_summaries: {
        Args: { p_user_ids: string[] };
        Returns: {
          role_code: string;
          role_id: string;
          role_name: string;
          user_id: string;
        }[];
      };
      get_chick_purchase_history: {
        Args: Record<PropertyKey, never>;
        Returns: {
          batch_code: string;
          birds_housed: number;
          flock_id: string;
          id: string;
          purchase_cost: string;
          purchased_on: string;
          supplier_name: string;
        }[];
      };
      get_customer_open_sales: {
        Args: { p_today: string };
        Returns: {
          customer_name: string;
          due_on: string;
          id: string;
          outstanding: string;
          overdue: boolean;
          paid_amount: string;
          payment_terms: string;
          sold_on: string;
          total_amount: string;
        }[];
      };
      get_customer_receivable_totals: {
        Args: { p_today: string };
        Returns: {
          customer_id: string;
          customer_name: string;
          outstanding: string;
          overdue_amount: string;
        }[];
      };
      get_daily_egg_production: {
        Args: { p_collection_date: string };
        Returns: {
          cracked_egg_count: string;
          dirty_egg_count: string;
          good_egg_count: string;
          grade_id: string;
          grade_name: string;
          shed_id: string;
          shed_name: string;
          total_egg_count: string;
        }[];
      };
      get_daily_expense_totals: {
        Args: { p_expense_date: string };
        Returns: {
          category_id: string;
          category_name: string;
          total_amount: string;
        }[];
      };
      get_egg_production_report: {
        Args: { p_from: string; p_offset: number; p_to: string };
        Returns: {
          cracked_egg_count: string;
          dirty_egg_count: string;
          entries: Json;
          good_egg_count: string;
          row_count: string;
          total_egg_count: string;
        }[];
      };
      get_egg_saleable_stock: {
        Args: Record<PropertyKey, never>;
        Returns: {
          available_eggs: string;
          grade_id: string;
          grade_name: string;
        }[];
      };
      get_egg_stock: {
        Args: Record<PropertyKey, never>;
        Returns: {
          farm_dirty_count: string;
          farm_good_count: string;
          grade_id: string;
          grade_name: string;
          purchased_count: string;
          stock_count: string;
        }[];
      };
      get_egg_stock_by_location: {
        Args: Record<PropertyKey, never>;
        Returns: {
          farm_dirty_count: string;
          farm_good_count: string;
          grade_id: string;
          grade_name: string;
          location_id: string;
          purchased_count: string;
          stock_count: string;
        }[];
      };
      get_egg_storage_stock: {
        Args: Record<PropertyKey, never>;
        Returns: {
          farm_dirty_count: string;
          farm_good_count: string;
          grade_id: string;
          grade_name: string;
          location: string;
          purchased_count: string;
          stock_count: string;
        }[];
      };
      get_feed_open_sales: {
        Args: { p_today: string };
        Returns: {
          customer_name: string;
          due_on: string;
          id: string;
          outstanding: string;
          overdue: boolean;
          paid_amount: string;
          payment_terms: string;
          sold_on: string;
          total_amount: string;
        }[];
      };
      get_feed_return_availability: {
        Args: { p_formula_id: string; p_shed_id: string };
        Returns: string;
      };
      get_flock_mortality_report: {
        Args: { p_from: string; p_offset: number; p_to: string };
        Returns: {
          birds_lost: string;
          entries: Json;
          row_count: string;
        }[];
      };
      get_flock_vaccine_schedule: {
        Args: { p_as_of: string; p_flock_id: string };
        Returns: {
          dose_label: string;
          due_date: string;
          id: string;
          reminder_visible: boolean;
          vaccination_date: string;
          vaccine_id: string;
          vaccine_name: string;
        }[];
      };
      get_hen_day_tally: {
        Args: {
          p_collection_date: string;
          p_flock_id: string;
          p_shed_id: string;
        };
        Returns: {
          collection_count: number;
          eggs_laid: number;
        }[];
      };
      get_paper_tray_dispatches: {
        Args: Record<PropertyKey, never>;
        Returns: {
          customer_name: string;
          quantity: number;
          sale_id: string;
          sold_on: string;
        }[];
      };
      get_plastic_tray_balances: {
        Args: Record<PropertyKey, never>;
        Returns: {
          adjustments: string;
          customer_id: string;
          customer_name: string;
          damaged: string;
          good: string;
          issued: string;
          outstanding: string;
        }[];
      };
      get_session_context: { Args: Record<PropertyKey, never>; Returns: Json };
      get_spending_report: {
        Args: {
          p_category: string;
          p_from: string;
          p_offset: number;
          p_to: string;
        };
        Returns: {
          categories: Json;
          entries: Json;
          entry_count: string;
          total_amount: string;
        }[];
      };
      get_unpurchased_flock_arrivals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          batch_code: string;
          birds_housed: number;
          id: string;
        }[];
      };
      has_permission: { Args: { permission_code: string }; Returns: boolean };
      is_active_authoritative_admin: {
        Args: { candidate_is_active: boolean; candidate_user_id: string };
        Returns: boolean;
      };
      is_authoritative_admin_role: {
        Args: { candidate_role_id: string };
        Returns: boolean;
      };
      record_chick_purchase: {
        Args: {
          p_flock_id: string;
          p_purchase_cost: string;
          p_purchased_on: string;
          p_request_id: string;
          p_submission_id: string;
          p_supplier_id: string;
        };
        Returns: string;
      };
      record_customer_payment: {
        Args: {
          p_amount: string;
          p_paid_on: string;
          p_request_id: string;
          p_sale_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_egg_collection: {
        Args: {
          p_collection_date: string;
          p_cracked_egg_count: number;
          p_dirty_egg_count: number;
          p_flock_id?: string;
          p_good_egg_count: number;
          p_grade_id: string;
          p_request_id: string;
          p_shed_id: string;
          p_shift: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_egg_purchase: {
        Args: {
          p_egg_count: number;
          p_grade_id: string;
          p_purchase_cost: string;
          p_purchased_on: string;
          p_request_id: string;
          p_source_name: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_egg_sale: {
        Args: {
          p_customer_id: string;
          p_due_on: string;
          p_egg_count: number;
          p_grade_id: string;
          p_request_id: string;
          p_sold_on: string;
          p_submission_id: string;
          p_terms: string;
          p_tray_count: number;
          p_tray_type: string;
          p_unit_price: string;
        };
        Returns: string;
      };
      record_egg_sale_with_trays: {
        Args: {
          p_customer_id: string;
          p_due_on: string;
          p_egg_count: number;
          p_grade_id: string;
          p_paper_tray_count: number;
          p_plastic_tray_count: number;
          p_request_id: string;
          p_sold_on: string;
          p_submission_id: string;
          p_terms: string;
          p_unit_price: string;
        };
        Returns: string;
      };
      record_egg_storage_movement: {
        Args: {
          p_direction: string;
          p_dirty_only: boolean;
          p_egg_count: number;
          p_grade_id: string;
          p_location_id: string;
          p_moved_on: string;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_expense: {
        Args: {
          p_amount: string;
          p_category_id: string;
          p_expense_date: string;
          p_payment_method: string;
          p_remarks?: string;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_feed_batch: {
        Args: {
          p_formula_version_id: string;
          p_produced_kg: string;
          p_produced_on: string;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_feed_formula_version: {
        Args: {
          p_basis_kg: string;
          p_composition: Json;
          p_name: string;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_feed_sale: {
        Args: {
          p_customer_id: string;
          p_due_on: string;
          p_formula_id: string;
          p_quantity_kg: string;
          p_request_id: string;
          p_sold_on: string;
          p_submission_id: string;
          p_terms: string;
          p_unit_price: string;
        };
        Returns: string;
      };
      record_feed_shed_movement: {
        Args: {
          p_direction: string;
          p_formula_id: string;
          p_moved_on: string;
          p_quantity_kg: string;
          p_request_id: string;
          p_shed_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_flock_mortality: {
        Args: {
          p_bird_count: number;
          p_flock_id: string;
          p_recorded_date: string;
          p_remarks: string;
          p_request_id: string;
          p_shed_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_flock_movement: {
        Args: {
          p_bird_count: number;
          p_destination_shed_id: string;
          p_flock_id: string;
          p_movement_date: string;
          p_request_id: string;
          p_source_shed_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_flock_stage: {
        Args: {
          p_flock_id: string;
          p_request_id: string;
          p_stage: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_ingredient_purchase: {
        Args: {
          p_ingredient_id: string;
          p_purchase_cost: string;
          p_purchased_on: string;
          p_quantity_kg: string;
          p_request_id: string;
          p_submission_id: string;
          p_supplier_id: string;
        };
        Returns: string;
      };
      record_medicine_purchase: {
        Args: {
          p_item_id: string;
          p_item_type: string;
          p_purchase_cost: string;
          p_purchased_on: string;
          p_quantity?: string;
          p_request_id: string;
          p_submission_id: string;
          p_supplier_id: string;
        };
        Returns: string;
      };
      record_paper_tray_purchase: {
        Args: {
          p_cost: string;
          p_purchased_on: string;
          p_quantity: number;
          p_request_id: string;
          p_submission_id: string;
          p_supplier_id: string;
        };
        Returns: string;
      };
      record_plastic_tray_activity: {
        Args: {
          p_customer_id: string;
          p_kind: string;
          p_quantity: number;
          p_recorded_on: string;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      record_vaccination: {
        Args: {
          p_flock_id?: string;
          p_remarks?: string;
          p_request_id: string;
          p_schedule_id?: string;
          p_shed_id?: string;
          p_submission_id: string;
          p_vaccination_date: string;
          p_vaccine_id: string;
        };
        Returns: string;
      };
      register_flock: {
        Args: {
          p_age_at_arrival: number;
          p_age_unit: string;
          p_arrival_date: string;
          p_batch_code: string;
          p_birds_housed: number;
          p_breed_id: string;
          p_initial_stage?: string;
          p_placements: Json;
          p_request_id: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      register_flock_with_purchase: {
        Args: {
          p_age_at_arrival: number;
          p_age_unit: string;
          p_arrival_date: string;
          p_batch_code: string;
          p_birds_housed: number;
          p_breed_id: string;
          p_initial_stage?: string;
          p_placements: Json;
          p_purchase_cost: string;
          p_purchased_on: string;
          p_request_id: string;
          p_submission_id: string;
          p_supplier_id: string;
        };
        Returns: string;
      };
      save_ingredient_purchase_setup: {
        Args: {
          p_kind: string;
          p_low_stock_kg?: string;
          p_name: string;
          p_request_id: string;
        };
        Returns: string;
      };
      set_egg_stock_inclusion: {
        Args: { p_include_dirty: boolean; p_request_id: string };
        Returns: boolean;
      };
      set_vaccine_reminder: {
        Args: {
          p_recipient_ids: string[];
          p_reminder_days?: number;
          p_request_id: string;
          p_schedule_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
