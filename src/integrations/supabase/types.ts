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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_calls: {
        Row: {
          action: string
          created_at: string
          duration_ms: number | null
          error_code: string | null
          id: string
          is_guest: boolean
          model: string
          session_id: string | null
          success: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          id?: string
          is_guest?: boolean
          model: string
          session_id?: string | null
          success: boolean
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          id?: string
          is_guest?: boolean
          model?: string
          session_id?: string | null
          success?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      ai_model_prices: {
        Row: {
          cost_usd_per_call: number | null
          model: string
          note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_usd_per_call?: number | null
          model: string
          note?: string | null
          updated_at?: string
        }
        Update: {
          cost_usd_per_call?: number | null
          model?: string
          note?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          event_data: Json | null
          event_type: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_data?: Json | null
          event_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_data?: Json | null
          event_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      blog_posts: {
        Row: {
          body_md: string
          cover_path: string | null
          created_at: string
          id: string
          meta_description_ka: string | null
          published: boolean
          published_at: string | null
          slug: string
          title_ka: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_md?: string
          cover_path?: string | null
          created_at?: string
          id?: string
          meta_description_ka?: string | null
          published?: boolean
          published_at?: string | null
          slug: string
          title_ka: string
          updated_at?: string
        }
        Update: {
          body_md?: string
          cover_path?: string | null
          created_at?: string
          id?: string
          meta_description_ka?: string | null
          published?: boolean
          published_at?: string | null
          slug?: string
          title_ka?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_facts: {
        Row: {
          active: boolean
          created_at: string
          fact: string
          id: string
          note: string | null
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          fact: string
          id?: string
          note?: string | null
          scope?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          fact?: string
          id?: string
          note?: string | null
          scope?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_unknown_questions: {
        Row: {
          bot_reply: string | null
          channel: string
          created_at: string
          fact_id: string | null
          id: string
          question: string
          session_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          bot_reply?: string | null
          channel: string
          created_at?: string
          fact_id?: string | null
          id?: string
          question: string
          session_id?: string | null
          status?: string
        }
        Update: {
          bot_reply?: string | null
          channel?: string
          created_at?: string
          fact_id?: string | null
          id?: string
          question?: string
          session_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_unknown_questions_fact_id_fkey"
            columns: ["fact_id"]
            isOneToOne: false
            referencedRelation: "bot_facts"
            referencedColumns: ["id"]
          },
        ]
      }
      callback_requests: {
        Row: {
          created_at: string
          email_error: string | null
          email_sent_at: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          lang: string | null
          note: string | null
          phone: string
          session_id: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          lang?: string | null
          note?: string | null
          phone: string
          session_id?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          lang?: string | null
          note?: string | null
          phone?: string
          session_id?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      catalog_designs: {
        Row: {
          ai_generated: boolean | null
          ai_prompt: string | null
          category: string | null
          created_at: string | null
          default_color: string | null
          default_product_id: string | null
          description_en: string | null
          description_ka: string | null
          id: string
          is_featured: boolean | null
          is_published: boolean | null
          meta_description_en: string | null
          meta_description_ka: string | null
          order_count: number | null
          print_file_url: string
          published_at: string | null
          slug: string
          tags: string[] | null
          thumbnail_url: string | null
          title_en: string | null
          title_ka: string
          updated_at: string | null
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          ai_generated?: boolean | null
          ai_prompt?: string | null
          category?: string | null
          created_at?: string | null
          default_color?: string | null
          default_product_id?: string | null
          description_en?: string | null
          description_ka?: string | null
          id?: string
          is_featured?: boolean | null
          is_published?: boolean | null
          meta_description_en?: string | null
          meta_description_ka?: string | null
          order_count?: number | null
          print_file_url: string
          published_at?: string | null
          slug: string
          tags?: string[] | null
          thumbnail_url?: string | null
          title_en?: string | null
          title_ka: string
          updated_at?: string | null
          view_count?: number | null
        }
        Update: {
          ai_generated?: boolean | null
          ai_prompt?: string | null
          category?: string | null
          created_at?: string | null
          default_color?: string | null
          default_product_id?: string | null
          description_en?: string | null
          description_ka?: string | null
          id?: string
          is_featured?: boolean | null
          is_published?: boolean | null
          meta_description_en?: string | null
          meta_description_ka?: string | null
          order_count?: number | null
          print_file_url?: string
          published_at?: string | null
          slug?: string
          tags?: string[] | null
          thumbnail_url?: string | null
          title_en?: string | null
          title_ka?: string
          updated_at?: string | null
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_designs_default_product_id_fkey"
            columns: ["default_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_logs: {
        Row: {
          content: string
          created_at: string
          id: string
          image_path: string | null
          lang: string | null
          role: string
          session_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          image_path?: string | null
          lang?: string | null
          role: string
          session_id: string
          user_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          image_path?: string | null
          lang?: string | null
          role?: string
          session_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      chat_ratings: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          lang: string | null
          page: string | null
          rating: number
          session_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          lang?: string | null
          page?: string | null
          rating: number
          session_id: string
          user_id?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          lang?: string | null
          page?: string | null
          rating?: number
          session_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      composite_events: {
        Row: {
          created_at: string
          event_data: Json | null
          event_type: string
          id: string
          order_id: string | null
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_data?: Json | null
          event_type: string
          id?: string
          order_id?: string | null
          session_id?: string | null
        }
        Update: {
          created_at?: string
          event_data?: Json | null
          event_type?: string
          id?: string
          order_id?: string | null
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "composite_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      corporate_inquiries: {
        Row: {
          color: string | null
          comment: string | null
          company_name: string
          contact_person: string
          created_at: string
          email: string
          id: string
          logo_path: string | null
          logo_paths: string[] | null
          phone: string
          status: string
          tax_id: string
          tshirt_quantity: number
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          comment?: string | null
          company_name: string
          contact_person: string
          created_at?: string
          email: string
          id?: string
          logo_path?: string | null
          logo_paths?: string[] | null
          phone: string
          status?: string
          tax_id: string
          tshirt_quantity: number
        }
        Update: {
          color?: string | null
          comment?: string | null
          company_name?: string
          contact_person?: string
          created_at?: string
          email?: string
          id?: string
          logo_path?: string | null
          logo_paths?: string[] | null
          phone?: string
          status?: string
          tax_id?: string
          tshirt_quantity?: number
        }
        Relationships: []
      }
      design_likes: {
        Row: {
          created_at: string
          design_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          design_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          design_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "design_likes_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
        ]
      }
      designs: {
        Row: {
          color: string
          created_at: string
          id: string
          is_published: boolean
          likes_count: number
          mockup_image_path: string | null
          placement_scale: number
          placement_x: number
          placement_y: number
          product: string
          prompt: string | null
          title: string
          transparent_image_path: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: string
          created_at?: string
          id?: string
          is_published?: boolean
          likes_count?: number
          mockup_image_path?: string | null
          placement_scale?: number
          placement_x?: number
          placement_y?: number
          product: string
          prompt?: string | null
          title?: string
          transparent_image_path?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_published?: boolean
          likes_count?: number
          mockup_image_path?: string | null
          placement_scale?: number
          placement_x?: number
          placement_y?: number
          product?: string
          prompt?: string | null
          title?: string
          transparent_image_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      dtf_agent_keys: {
        Row: {
          created_at: string
          id: string
          key_sha256: string
          label: string
          last_used_at: string | null
          revoked: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_sha256: string
          label: string
          last_used_at?: string | null
          revoked?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          key_sha256?: string
          label?: string
          last_used_at?: string | null
          revoked?: boolean
        }
        Relationships: []
      }
      dtf_items: {
        Row: {
          board_x: number | null
          board_y: number | null
          created_at: string
          created_by: string | null
          file_path: string
          height_cm: number
          height_px: number | null
          id: string
          job_id: string | null
          job_part: string | null
          label: string | null
          notes: string | null
          order_id: string | null
          qty: number
          rotation: number
          sheet_id: string | null
          side: string | null
          source: string
          status: string
          updated_at: string
          width_cm: number
          width_px: number | null
        }
        ComputedFields: never
        Insert: {
          board_x?: number | null
          board_y?: number | null
          created_at?: string
          created_by?: string | null
          file_path: string
          height_cm: number
          height_px?: number | null
          id?: string
          job_id?: string | null
          job_part?: string | null
          label?: string | null
          notes?: string | null
          order_id?: string | null
          qty?: number
          rotation?: number
          sheet_id?: string | null
          side?: string | null
          source: string
          status?: string
          updated_at?: string
          width_cm: number
          width_px?: number | null
        }
        Update: {
          board_x?: number | null
          board_y?: number | null
          created_at?: string
          created_by?: string | null
          file_path?: string
          height_cm?: number
          height_px?: number | null
          id?: string
          job_id?: string | null
          job_part?: string | null
          label?: string | null
          notes?: string | null
          order_id?: string | null
          qty?: number
          rotation?: number
          sheet_id?: string | null
          side?: string | null
          source?: string
          status?: string
          updated_at?: string
          width_cm?: number
          width_px?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "dtf_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dtf_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dtf_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dtf_items_sheet_id_fkey"
            columns: ["sheet_id"]
            isOneToOne: false
            referencedRelation: "dtf_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      dtf_jobs: {
        Row: {
          ai: Json | null
          client: string | null
          color: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          page: number | null
          product: string | null
          quality: string | null
          sides: NonNullable<Json>
          sizes: NonNullable<Json>
          sketch_path: string | null
          source_name: string | null
          status: string
          total_qty: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai?: Json | null
          client?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          page?: number | null
          product?: string | null
          quality?: string | null
          sides?: NonNullable<Json>
          sizes?: NonNullable<Json>
          sketch_path?: string | null
          source_name?: string | null
          status?: string
          total_qty?: number | null
          updated_at?: string
        }
        Update: {
          ai?: Json | null
          client?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          page?: number | null
          product?: string | null
          quality?: string | null
          sides?: NonNullable<Json>
          sizes?: NonNullable<Json>
          sketch_path?: string | null
          source_name?: string | null
          status?: string
          total_qty?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      dtf_sheets: {
        Row: {
          created_at: string
          created_by: string | null
          error: string | null
          gap_mm: number
          id: string
          layout: NonNullable<Json>
          length_cm: number
          name: string | null
          output_format: string
          output_name: string | null
          processed_at: string | null
          sent_at: string | null
          status: string
          updated_at: string
          width_cm: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error?: string | null
          gap_mm?: number
          id?: string
          layout?: NonNullable<Json>
          length_cm?: number
          name?: string | null
          output_format?: string
          output_name?: string | null
          processed_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          width_cm?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error?: string | null
          gap_mm?: number
          id?: string
          layout?: NonNullable<Json>
          length_cm?: number
          name?: string | null
          output_format?: string
          output_name?: string | null
          processed_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          width_cm?: number
        }
        Relationships: []
      }
      email_bot_log: {
        Row: {
          category: string
          created_at: string
          has_reply: boolean
          id: string
          invoice: Json | null
          message_id: string
          note: string | null
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          has_reply?: boolean
          id?: string
          invoice?: Json | null
          message_id: string
          note?: string | null
          thread_id: string
        }
        Update: {
          category?: string
          created_at?: string
          has_reply?: boolean
          id?: string
          invoice?: Json | null
          message_id?: string
          note?: string | null
          thread_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      email_unsubscribes: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          created_at: string
          email: string | null
          handled: boolean
          id: string
          message: string
          order_id: string | null
          page: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          handled?: boolean
          id?: string
          message: string
          order_id?: string | null
          page?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          handled?: boolean
          id?: string
          message?: string
          order_id?: string | null
          page?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      fixed_costs: {
        Row: {
          active: boolean
          amount: number
          created_at: string
          currency: string
          end_on: string | null
          id: string
          name: string
          note: string | null
          paid_on: string | null
          period: string
          start_on: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount: number
          created_at?: string
          currency: string
          end_on?: string | null
          id?: string
          name: string
          note?: string | null
          paid_on?: string | null
          period: string
          start_on?: string | null
        }
        Update: {
          active?: boolean
          amount?: number
          created_at?: string
          currency?: string
          end_on?: string | null
          id?: string
          name?: string
          note?: string | null
          paid_on?: string | null
          period?: string
          start_on?: string | null
        }
        Relationships: []
      }
      generations: {
        Row: {
          color: string
          created_at: string
          id: string
          is_guest: boolean
          mockup_image_path: string | null
          product: string
          prompt: string | null
          session_id: string | null
          style: string | null
          transparent_image_path: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          color: string
          created_at?: string
          id?: string
          is_guest?: boolean
          mockup_image_path?: string | null
          product: string
          prompt?: string | null
          session_id?: string | null
          style?: string | null
          transparent_image_path?: string | null
          user_id?: string | null
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_guest?: boolean
          mockup_image_path?: string | null
          product?: string
          prompt?: string | null
          session_id?: string | null
          style?: string | null
          transparent_image_path?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      marketing_spend: {
        Row: {
          ad_id: string | null
          adset: string | null
          amount_usd: number
          campaign: string | null
          channel: string
          created_at: string
          date: string
          id: string
          note: string | null
          result_type: string | null
          results: number | null
        }
        ComputedFields: never
        Insert: {
          ad_id?: string | null
          adset?: string | null
          amount_usd: number
          campaign?: string | null
          channel: string
          created_at?: string
          date: string
          id?: string
          note?: string | null
          result_type?: string | null
          results?: number | null
        }
        Update: {
          ad_id?: string | null
          adset?: string | null
          amount_usd?: number
          campaign?: string | null
          channel?: string
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          result_type?: string | null
          results?: number | null
        }
        Relationships: []
      }
      meta_ads: {
        Row: {
          ad_id: string
          ad_name: string
          adset_name: string | null
          campaign_name: string | null
          created_at: string | null
          platform: string | null
        }
        ComputedFields: never
        Insert: {
          ad_id: string
          ad_name: string
          adset_name?: string | null
          campaign_name?: string | null
          created_at?: string | null
          platform?: string | null
        }
        Update: {
          ad_id?: string
          ad_name?: string
          adset_name?: string | null
          campaign_name?: string | null
          created_at?: string | null
          platform?: string | null
        }
        Relationships: []
      }
      newsletter_recipients: {
        Row: {
          campaign: string
          created_at: string
          email: string
          error: string | null
          sent_at: string | null
          source: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          campaign: string
          created_at?: string
          email: string
          error?: string | null
          sent_at?: string | null
          source?: string | null
          status?: string
        }
        Update: {
          campaign?: string
          created_at?: string
          email?: string
          error?: string | null
          sent_at?: string | null
          source?: string | null
          status?: string
        }
        Relationships: []
      }
      order_attribution: {
        Row: {
          cart_id: string | null
          created_at: string
          ft_campaign: string | null
          ft_content: string | null
          ft_fbclid: string | null
          ft_gclid: string | null
          ft_landing_page: string | null
          ft_medium: string | null
          ft_referrer: string | null
          ft_seen_at: string | null
          ft_source: string | null
          ft_term: string | null
          in_app: string | null
          lt_campaign: string | null
          lt_content: string | null
          lt_fbclid: string | null
          lt_gclid: string | null
          lt_landing_page: string | null
          lt_medium: string | null
          lt_referrer: string | null
          lt_seen_at: string | null
          lt_source: string | null
          lt_term: string | null
          manual_channel: string | null
          manual_note: string | null
          manual_set_at: string | null
          manual_set_by: string | null
          order_id: string
        }
        ComputedFields: never
        Insert: {
          cart_id?: string | null
          created_at?: string
          ft_campaign?: string | null
          ft_content?: string | null
          ft_fbclid?: string | null
          ft_gclid?: string | null
          ft_landing_page?: string | null
          ft_medium?: string | null
          ft_referrer?: string | null
          ft_seen_at?: string | null
          ft_source?: string | null
          ft_term?: string | null
          in_app?: string | null
          lt_campaign?: string | null
          lt_content?: string | null
          lt_fbclid?: string | null
          lt_gclid?: string | null
          lt_landing_page?: string | null
          lt_medium?: string | null
          lt_referrer?: string | null
          lt_seen_at?: string | null
          lt_source?: string | null
          lt_term?: string | null
          manual_channel?: string | null
          manual_note?: string | null
          manual_set_at?: string | null
          manual_set_by?: string | null
          order_id: string
        }
        Update: {
          cart_id?: string | null
          created_at?: string
          ft_campaign?: string | null
          ft_content?: string | null
          ft_fbclid?: string | null
          ft_gclid?: string | null
          ft_landing_page?: string | null
          ft_medium?: string | null
          ft_referrer?: string | null
          ft_seen_at?: string | null
          ft_source?: string | null
          ft_term?: string | null
          in_app?: string | null
          lt_campaign?: string | null
          lt_content?: string | null
          lt_fbclid?: string | null
          lt_gclid?: string | null
          lt_landing_page?: string | null
          lt_medium?: string | null
          lt_referrer?: string | null
          lt_seen_at?: string | null
          lt_source?: string | null
          lt_term?: string | null
          manual_channel?: string | null
          manual_note?: string | null
          manual_set_at?: string | null
          manual_set_by?: string | null
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_attribution_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_events: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          created_at: string
          field: string
          id: number
          new_value: string | null
          old_value: string | null
          order_id: string
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          field: string
          id?: number
          new_value?: string | null
          old_value?: string | null
          order_id: string
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          field?: string
          id?: number
          new_value?: string | null
          old_value?: string | null
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          acked_at: string | null
          acked_by_email: string | null
          back_mockup_url: string | null
          back_transparent_image_url: string | null
          bog_order_id: string | null
          cart_id: string | null
          color: string | null
          comment: string | null
          created_at: string
          delivery_address: string | null
          delivery_price: number
          delivery_type: string
          design_state: Json | null
          done_at: string | null
          done_by_email: string | null
          email: string
          first_name: string
          front_mockup_url: string | null
          id: string
          is_studio: boolean
          last_name: string
          paid_at: string | null
          payment_provider: string
          payment_status: string
          phone: string
          product: string
          product_price: number
          prompt: string | null
          size: string | null
          staff_notified_at: string | null
          status: string
          sub_product: string | null
          total_price: number
          transparent_image_url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acked_at?: string | null
          acked_by_email?: string | null
          back_mockup_url?: string | null
          back_transparent_image_url?: string | null
          bog_order_id?: string | null
          cart_id?: string | null
          color?: string | null
          comment?: string | null
          created_at?: string
          delivery_address?: string | null
          delivery_price?: number
          delivery_type?: string
          design_state?: Json | null
          done_at?: string | null
          done_by_email?: string | null
          email: string
          first_name: string
          front_mockup_url?: string | null
          id?: string
          is_studio?: boolean
          last_name: string
          paid_at?: string | null
          payment_provider?: string
          payment_status?: string
          phone?: string
          product: string
          product_price?: number
          prompt?: string | null
          size?: string | null
          staff_notified_at?: string | null
          status?: string
          sub_product?: string | null
          total_price?: number
          transparent_image_url?: string | null
          user_id?: string | null
        }
        Update: {
          acked_at?: string | null
          acked_by_email?: string | null
          back_mockup_url?: string | null
          back_transparent_image_url?: string | null
          bog_order_id?: string | null
          cart_id?: string | null
          color?: string | null
          comment?: string | null
          created_at?: string
          delivery_address?: string | null
          delivery_price?: number
          delivery_type?: string
          design_state?: Json | null
          done_at?: string | null
          done_by_email?: string | null
          email?: string
          first_name?: string
          front_mockup_url?: string | null
          id?: string
          is_studio?: boolean
          last_name?: string
          paid_at?: string | null
          payment_provider?: string
          payment_status?: string
          phone?: string
          product?: string
          product_price?: number
          prompt?: string | null
          size?: string | null
          staff_notified_at?: string | null
          status?: string
          sub_product?: string | null
          total_price?: number
          transparent_image_url?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      partners: {
        Row: {
          active: boolean
          created_at: string
          id: string
          logo_path: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          logo_path: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          logo_path?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      portfolio_items: {
        Row: {
          active: boolean | null
          alt_text: string | null
          category: string | null
          created_at: string | null
          id: string
          image_path: string
          sort_order: number | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          alt_text?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_path: string
          sort_order?: number | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          alt_text?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_path?: string
          sort_order?: number | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      price_floors: {
        Row: {
          min_price: number
          price_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          min_price: number
          price_key: string
          updated_at?: string
        }
        Update: {
          min_price?: number
          price_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          base_price: number | null
          colors: NonNullable<Json>
          created_at: string | null
          description_en: string | null
          description_ka: string | null
          display_name_en: string | null
          display_name_ka: string
          display_order: number | null
          id: string
          is_active: boolean | null
          mockup_image_url: string | null
          print_area_height: number
          print_area_width: number
          print_area_x: number
          print_area_y: number
          quality: string
          sizes: string[] | null
          slug: string
          sub_product: string | null
          type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          base_price?: number | null
          colors?: NonNullable<Json>
          created_at?: string | null
          description_en?: string | null
          description_ka?: string | null
          display_name_en?: string | null
          display_name_ka: string
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          mockup_image_url?: string | null
          print_area_height?: number
          print_area_width?: number
          print_area_x?: number
          print_area_y?: number
          quality?: string
          sizes?: string[] | null
          slug: string
          sub_product?: string | null
          type: string
          updated_at?: string | null
        }
        Update: {
          base_price?: number | null
          colors?: NonNullable<Json>
          created_at?: string | null
          description_en?: string | null
          description_ka?: string | null
          display_name_en?: string | null
          display_name_ka?: string
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          mockup_image_url?: string | null
          print_area_height?: number
          print_area_width?: number
          print_area_x?: number
          print_area_y?: number
          quality?: string
          sizes?: string[] | null
          slug?: string
          sub_product?: string | null
          type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          is_anonymous: boolean | null
          is_blocked: boolean
          is_exempt: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_anonymous?: boolean | null
          is_blocked?: boolean
          is_exempt?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_anonymous?: boolean | null
          is_blocked?: boolean
          is_exempt?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_limit: {
        Row: {
          bucket_key: string
          created_at: string
          id: number
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          created_at?: string
          id?: never
        }
        Update: {
          bucket_key?: string
          created_at?: string
          id?: never
        }
        Relationships: []
      }
      report_recipients: {
        Row: {
          active: boolean
          created_at: string
          email: string
          report: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          report?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          report?: string
        }
        Relationships: []
      }
      showroom_events: {
        Row: {
          campaign: string | null
          created_at: string
          detail: string | null
          event: string
          id: string
          medium: string | null
          session_id: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          campaign?: string | null
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          medium?: string | null
          session_id: string
          source?: string | null
        }
        Update: {
          campaign?: string | null
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          medium?: string | null
          session_id?: string
          source?: string | null
        }
        Relationships: []
      }
      showroom_photos: {
        Row: {
          active: boolean | null
          created_at: string | null
          id: string
          name: string | null
          photo_path: string
          sort_order: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          id?: string
          name?: string | null
          photo_path: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          id?: string
          name?: string | null
          photo_path?: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      social_ad_referrals: {
        Row: {
          ad_id: string | null
          ad_id_key: string | null
          ad_title: string | null
          channel: string
          conversation_key: string | null
          created_at: string
          customer_id: string
          id: string
          occurred_at: string
          page_id: string
          raw: NonNullable<Json>
          ref: string | null
          source: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          ad_id?: string | null
          ad_id_key?: never
          ad_title?: string | null
          channel: string
          conversation_key?: never
          created_at?: string
          customer_id: string
          id?: string
          occurred_at: string
          page_id: string
          raw?: NonNullable<Json>
          ref?: string | null
          source?: string | null
          type?: string | null
        }
        Update: {
          ad_id?: string | null
          ad_id_key?: never
          ad_title?: string | null
          channel?: string
          conversation_key?: never
          created_at?: string
          customer_id?: string
          id?: string
          occurred_at?: string
          page_id?: string
          raw?: NonNullable<Json>
          ref?: string | null
          source?: string | null
          type?: string | null
        }
        Relationships: []
      }
      social_bot_handoffs: {
        Row: {
          conversation_key: string
          created_at: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_key: string
          created_at?: string
          reason?: string | null
        }
        Update: {
          conversation_key?: string
          created_at?: string
          reason?: string | null
        }
        Relationships: []
      }
      social_bot_replies: {
        Row: {
          conversation_key: string
          created_at: string
          id: string
          kind: string
          meta_message_id: string | null
          text: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_key: string
          created_at?: string
          id?: string
          kind: string
          meta_message_id?: string | null
          text?: string | null
        }
        Update: {
          conversation_key?: string
          created_at?: string
          id?: string
          kind?: string
          meta_message_id?: string | null
          text?: string | null
        }
        Relationships: []
      }
      social_bot_settings: {
        Row: {
          allow_keys: string[]
          enabled: boolean
          id: boolean
          quick_reply_keys: string[]
          schedule: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_keys?: string[]
          enabled?: boolean
          id?: boolean
          quick_reply_keys?: string[]
          schedule?: string
          updated_at?: string
        }
        Update: {
          allow_keys?: string[]
          enabled?: boolean
          id?: boolean
          quick_reply_keys?: string[]
          schedule?: string
          updated_at?: string
        }
        Relationships: []
      }
      social_contacts: {
        Row: {
          bot_label_error: string | null
          bot_labeled_at: string | null
          channel: string
          conversation_key: string
          name: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          bot_label_error?: string | null
          bot_labeled_at?: string | null
          channel: string
          conversation_key: string
          name?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          bot_label_error?: string | null
          bot_labeled_at?: string | null
          channel?: string
          conversation_key?: string
          name?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      social_messages: {
        Row: {
          attachments: NonNullable<Json>
          channel: string
          conversation_key: string | null
          created_at: string
          customer_id: string
          direction: string
          id: string
          meta_message_id: string
          page_id: string
          sender_id: string
          sent_at: string
          text: string | null
          unsupported: boolean
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          channel: string
          conversation_key?: never
          created_at?: string
          customer_id: string
          direction: string
          id?: string
          meta_message_id: string
          page_id: string
          sender_id: string
          sent_at: string
          text?: string | null
          unsupported?: boolean
        }
        Update: {
          attachments?: NonNullable<Json>
          channel?: string
          conversation_key?: never
          created_at?: string
          customer_id?: string
          direction?: string
          id?: string
          meta_message_id?: string
          page_id?: string
          sender_id?: string
          sent_at?: string
          text?: string | null
          unsupported?: boolean
        }
        Relationships: []
      }
      social_order_drafts: {
        Row: {
          cart_id: string | null
          channel: string
          conversation_key: string
          created_at: string
          customer: NonNullable<Json>
          delivery_price: number | null
          delivery_type: string | null
          id: string
          items: NonNullable<Json>
          lines: Json | null
          receipt: Json | null
          status: string
          total: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cart_id?: string | null
          channel: string
          conversation_key: string
          created_at?: string
          customer?: NonNullable<Json>
          delivery_price?: number | null
          delivery_type?: string | null
          id?: string
          items?: NonNullable<Json>
          lines?: Json | null
          receipt?: Json | null
          status?: string
          total?: number | null
          updated_at?: string
        }
        Update: {
          cart_id?: string | null
          channel?: string
          conversation_key?: string
          created_at?: string
          customer?: NonNullable<Json>
          delivery_price?: number | null
          delivery_type?: string | null
          id?: string
          items?: NonNullable<Json>
          lines?: Json | null
          receipt?: Json | null
          status?: string
          total?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      social_sketch_files: {
        Row: {
          channel: string
          conversation_key: string
          created_at: string
          downloaded_at: string | null
          id: string
          kind: string
          print_path: string | null
          sketch_url: string
          source_path: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          conversation_key: string
          created_at?: string
          downloaded_at?: string | null
          id?: string
          kind: string
          print_path?: string | null
          sketch_url: string
          source_path?: string | null
        }
        Update: {
          channel?: string
          conversation_key?: string
          created_at?: string
          downloaded_at?: string | null
          id?: string
          kind?: string
          print_path?: string | null
          sketch_url?: string
          source_path?: string | null
        }
        Relationships: []
      }
      spend_settings: {
        Row: {
          id: boolean
          updated_at: string
          usd_gel: number | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          updated_at?: string
          usd_gel?: number | null
        }
        Update: {
          id?: boolean
          updated_at?: string
          usd_gel?: number | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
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
        ComputedFields: never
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_ad_funnel: {
        Args: { p_from: string; p_to: string }
        Returns: {
          ad_id: string
          ad_name: string
          conversations: number
          paid: number
          paid_without_price: number
          requisites: number
          revenue_gel: number
          spend_usd: number
        }[]
      }
      admin_ai_spend: {
        Args: { p_from: string; p_to: string }
        Returns: {
          action: string
          calls_failed: number
          calls_failed_maybe_billed: number
          calls_ok: number
          cost: number
          cost_max: number
          day: string
          model: string
          unit_cost: number
        }[]
      }
      admin_list_chat_messages: {
        Args: { p_session_id: string }
        Returns: {
          content: string
          created_at: string
          image_path: string
          lang: string
          role: string
        }[]
      }
      admin_list_chat_sessions: {
        Args: { p_limit: number; p_offset: number }
        Returns: {
          first_at: string
          last_at: string
          last_user_snippet: string
          message_count: number
          session_id: string
          user_email: string
          user_id: string
        }[]
      }
      admin_list_generations: {
        Args: { p_limit: number; p_offset: number }
        Returns: {
          color: string
          created_at: string
          id: string
          is_guest: boolean
          mockup_image_path: string
          product: string
          prompt: string
          session_id: string
          style: string
          transparent_image_path: string
          user_display_name: string
          user_email: string
          user_gen_count: number
          user_id: string
          user_paid_order_count: number
        }[]
      }
      admin_showroom_funnel: {
        Args: { p_days?: number }
        Returns: {
          day: string
          event: string
          medium: string
          sessions: number
          source: string
        }[]
      }
      admin_update_order: {
        Args: { p_field: string; p_order_id: string; p_value: string }
        Returns: Json
      }
      check_and_increment_rate_limit: {
        Args: { p_day_limit: number; p_hour_limit: number; p_key: string }
        Returns: boolean
      }
      check_generation_block: {
        Args: { p_action: string; p_user_id: string }
        Returns: boolean
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      get_generations_by_session: {
        Args: { p_session_id: string }
        Returns: {
          color: string
          created_at: string
          id: string
          mockup_image_path: string
          product: string
          prompt: string
          style: string
          transparent_image_path: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      record_order_attribution: {
        Args: { p: Json; p_order_id: string }
        Returns: undefined
      }
      report_brands: {
        Args: { p_from: string; p_to: string }
        Returns: {
          avg_price: number
          bog_items: number
          bog_revenue: number
          brand: string
          other_items: number
          other_revenue: number
          tbc_items: number
          tbc_revenue: number
          total_items: number
          total_revenue: number
          type: string
        }[]
      }
      report_meta: {
        Args: { p_from: string; p_to: string }
        Returns: {
          total_orders: number
          unknown_providers: string
        }[]
      }
      submit_chat_rating: {
        Args: {
          p_comment: string
          p_lang: string
          p_page: string
          p_rating: number
          p_session_id: string
        }
        Returns: undefined
      }
      unsubscribe_email: { Args: { p_email: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
