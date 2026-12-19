// Database types for the "New Website Preview" Supabase project.
// Regenerate after schema changes (Supabase CLI: `supabase gen types typescript`).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Table<Row, Required extends keyof Row, Rel = []> = {
  Row: Row
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>
  Update: Partial<Row>
  Relationships: Rel
}

export type WorkspaceRole = 'owner' | 'manager' | 'salesperson'
export type BillingStatus = 'paid' | 'unpaid' | 'pending'
export type AgencyPlan = 'standard' | 'prompt_studio'
export type ProjectStatus = 'draft' | 'in_review' | 'sent' | 'negotiating' | 'won' | 'lost' | 'archived'
export type PreviewStatus = 'draft' | 'published' | 'archived'

export type ProfileRow = {
  id: string
  full_name: string | null
  avatar_url: string | null
  created_at: string
  updated_at: string
}

export type WorkspaceRow = {
  id: string
  name: string
  owner_id: string
  logo_url: string | null
  brand_color?: string | null
  show_splash?: boolean
  mailing_address?: string | null
  activity_alerts?: boolean
  billing_status?: BillingStatus
  plan?: AgencyPlan
  pitch_limit?: number | null
  prompt_guide?: string | null
  prompt_limit_month?: number
  prompt_guide_fields?: Record<string, string>
  prompt_guide_version?: number
  credits_month?: number
  credits_unlimited?: boolean
  unlimited_label?: string | null
  deleted_at?: string | null
  created_at: string
  updated_at: string
}

export type FoundationRow = { id: string; body: string; note: string | null; version?: string; state?: 'draft' | 'active' | 'retired'; created_by: string | null; created_at: string }
export type StyleGuideRow = { id: string; industry: string; name: string; body: string; tags: string[]; archived: boolean; created_at: string; updated_at: string }
export type PromptTier = 'standard' | 'advanced' | 'premium'
export type PromptRunRow = { id: string; workspace_id: string; brand_id: string; status: 'running' | 'done' | 'failed'; error: string | null; tier?: PromptTier; units?: number; parts_expected?: number; parts_done?: number; image_paths?: string[]; input_tokens?: number | null; output_tokens?: number | null; model?: string | null; style_guide_id: string | null; site_url: string | null; notes: string | null; created_by: string | null; created_at: string; finished_at: string | null; engine?: string; concept_count?: number; credits?: number; snapshot_id?: string | null; industry_slug?: string | null; style_slug?: string | null; secondary_style_slug?: string | null; preferences?: Record<string, unknown>; stage?: string; updated_at?: string }
export type BrandPromptRow = { id: string; workspace_id: string; brand_id: string; run_id: string | null; variant: 'A' | 'B' | 'C'; title: string; body: string; style_guide_id: string | null; site_url: string | null; brief: string | null; is_reference?: boolean; concept_id?: string | null; kind?: 'concept' | 'continuation'; parent_id?: string | null; description?: string; char_count?: number | null; created_by: string | null; created_at: string }
export type BuildStatus = 'requested' | 'building' | 'done' | 'cancelled'
export type BuildRequestRow = { id: string; workspace_id: string; brand_id: string; status: BuildStatus; notes: string | null; project_id: string | null; requested_by: string | null; created_at: string; updated_at: string; finished_at: string | null }
export type AdminBuildRow = { id: string; workspace_id: string; agency: string; brand_id: string; brand: string; website_url: string | null; status: BuildStatus; notes: string | null; created_at: string; prompts: number; has_login: boolean; project_id: string | null }
export type BrandLoginRow = { brand_id: string; workspace_id: string; label: string; login_url: string | null; username: string | null; secret_id: string | null; studio_url?: string | null; updated_by: string | null; updated_at: string }
export type VaultViewRow = { id: number; brand_id: string; workspace_id: string; user_id: string | null; user_name: string | null; action: 'viewed' | 'changed'; created_at: string }
export type AdminAgencyRow = {
  id: string; name: string; logo_url: string | null; billing_status: BillingStatus; plan: AgencyPlan; pitch_limit: number | null; created_at: string
  owner_name: string | null; users: number; salespeople: number; brands: number; projects: number; previews: number; prompt_runs_month: number; last_activity: string | null
}

export type TrashKind = 'agency' | 'brand' | 'project' | 'preview'
export type TrashRow = { kind: TrashKind; id: string; workspace_id: string; agency_name: string; name: string; detail: string; deleted_at: string; deleted_by_name: string | null; items: number }

export type WorkspaceMemberRow = {
  workspace_id: string
  user_id: string
  role: WorkspaceRole
  created_at: string
}

export type BrandRow = {
  id: string
  workspace_id: string
  name: string
  website_url: string | null
  logo_url: string | null
  primary_color: string | null
  secondary_color?: string | null
  contact_email?: string | null
  offer?: string | null
  city?: string | null
  state?: string | null
  phone?: string | null
  address?: string | null
  place_id?: string | null
  rating?: number | null
  review_count?: number | null
  lat?: number | null
  lng?: number | null
  tags: string[]
  is_favorite: boolean
  notes: string | null
  deleted_at?: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ProjectRow = {
  id: string
  workspace_id: string
  brand_id: string
  name: string
  status: ProjectStatus
  deleted_at?: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type PreviewRow = {
  id: string
  workspace_id: string
  project_id: string
  label: string
  website_url: string
  page_title: string | null
  favicon_url: string | null
  embed_compatible: boolean | null
  status: PreviewStatus
  share_slug: string | null
  published_at: string | null
  settings: Json
  deleted_at?: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ContactRow = {
  id: string
  workspace_id: string
  brand_id: string | null
  full_name: string
  email: string | null
  phone: string | null
  role: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ResponseKind = 'view' | 'form' | 'feedback' | 'approval' | 'changes' | 'prize' | 'package' | 'quote' | 'chat' | 'screenshot' | 'comment' | 'choice'

export type ResponseRow = {
  id: string
  workspace_id: string
  preview_id: string
  kind: ResponseKind
  component_id: string | null
  component_name: string | null
  visitor_id: string | null
  visitor_name: string | null
  visitor_email: string | null
  data: Json
  status: 'new' | 'resolved'
  reply?: string | null
  replied_at?: string | null
  replied_by?: string | null
  /** Set when the order is paid: by the agency now, by a payment webhook later. */
  paid_at?: string | null
  paid_amount?: number | null
  paid_via?: string | null
  created_at: string
}

export type EmailRow = {
  id: string
  workspace_id: string
  preview_id: string
  contact_id: string | null
  to_email: string
  to_name: string | null
  subject: string
  message: string
  status: 'queued' | 'sent' | 'manual' | 'failed'
  error: string | null
  send_count: number
  last_sent_at: string | null
  created_by: string | null
  created_at: string
}

export type SavedKind = 'form' | 'offer'

export type SavedComponentRow = {
  id: string
  workspace_id: string
  kind: SavedKind
  name: string
  component: Json
  created_by: string | null
  created_at: string
  updated_at: string
}

export type Billing = 'one_time' | 'monthly' | 'yearly'

export type ProductRow = {
  id: string
  workspace_id: string
  name: string
  description: string | null
  category: string | null
  price: number
  billing: Billing
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export type PresenceRow = {
  preview_id: string
  workspace_id: string
  visitor_id: string
  visitor_name: string | null
  screen: string | null
  device: string | null
  first_seen: string
  last_seen: string
}

export type TaskRow = {
  id: string
  workspace_id: string
  title: string
  due_date: string | null
  done_at: string | null
  brand_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ProposalStatus = 'draft' | 'sent' | 'viewed' | 'negotiating' | 'accepted' | 'declined'
export type ProposalItem = { name: string; description?: string | null; price: number; qty: number; billing: Billing }

export type ProposalRow = {
  id: string
  workspace_id: string
  brand_id: string
  title: string
  items: Json
  discount: number
  total: number
  notes: string | null
  status: ProposalStatus
  sent_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type Database = {
  __InternalSupabase: { PostgrestVersion: '17.1' }
  public: {
    Tables: {
      profiles: Table<ProfileRow, 'id'>
      workspaces: Table<WorkspaceRow, 'name' | 'owner_id'>
      workspace_members: Table<
        WorkspaceMemberRow,
        'workspace_id' | 'user_id',
        [
          {
            foreignKeyName: 'workspace_members_workspace_id_fkey'
            columns: ['workspace_id']
            isOneToOne: false
            referencedRelation: 'workspaces'
            referencedColumns: ['id']
          },
        ]
      >
      brands: Table<BrandRow, 'name' | 'workspace_id'>
      projects: Table<ProjectRow, 'name' | 'workspace_id' | 'brand_id'>
      previews: Table<PreviewRow, 'workspace_id' | 'project_id' | 'website_url'>
      contacts: Table<ContactRow, 'workspace_id' | 'full_name'>
      products: Table<ProductRow, 'workspace_id' | 'name'>
      saved_components: Table<SavedComponentRow, 'workspace_id' | 'kind' | 'name' | 'component'>
      proposals: Table<ProposalRow, 'workspace_id' | 'brand_id' | 'title'>
      preview_responses: Table<ResponseRow, 'workspace_id' | 'preview_id' | 'kind'>
      preview_emails: Table<EmailRow, 'workspace_id' | 'preview_id' | 'to_email' | 'subject'>
      preview_presence: Table<PresenceRow, 'workspace_id' | 'preview_id' | 'visitor_id'>
      tasks: Table<TaskRow, 'workspace_id' | 'title'>
      prompt_foundation: Table<FoundationRow, 'body'>
      style_guides: Table<StyleGuideRow, 'industry' | 'name' | 'body'>
      prompt_runs: Table<PromptRunRow, 'workspace_id' | 'brand_id'>
      brand_prompts: Table<BrandPromptRow, 'workspace_id' | 'brand_id' | 'variant' | 'title' | 'body'>
      platform_limits: Table<{ id: boolean; prompt_runs_per_day: number; updated_at: string }, never>
      build_requests: Table<BuildRequestRow, 'workspace_id' | 'brand_id'>
      brand_logins: Table<BrandLoginRow, 'brand_id' | 'workspace_id'>
      vault_views: Table<VaultViewRow, 'brand_id' | 'workspace_id' | 'action'>
    }
    Views: { [_ in never]: never }
    Functions: {
      create_preview: {
        Args: {
          p_workspace_id: string
          p_website_url: string
          p_brand_id?: string | null
          p_brand_name?: string | null
          p_project_name?: string | null
        }
        Returns: string
      }
      am_platform_admin: { Args: Record<string, never>; Returns: boolean }
      move_to_trash: { Args: { p_kind: TrashKind; p_id: string }; Returns: string }
      restore_from_trash: { Args: { p_kind: TrashKind; p_id: string }; Returns: undefined }
      purge_from_trash: { Args: { p_kind: TrashKind; p_id: string }; Returns: undefined }
      list_trash: { Args: { p_workspace_id?: string | null }; Returns: TrashRow[] }
      duplicate_project: { Args: { p_project_id: string; p_target_brand_id?: string | null; p_name?: string | null }; Returns: string }
      duplicate_brand: { Args: { p_brand_id: string; p_target_workspace_id?: string | null; p_name?: string | null }; Returns: string }
      admin_create_agency: { Args: { p_name: string; p_owner_email?: string | null }; Returns: string }
      admin_set_agency_owner: { Args: { p_workspace_id: string; p_owner_email: string }; Returns: undefined }
      admin_agencies: { Args: Record<string, never>; Returns: AdminAgencyRow[] }
      admin_build_queue: { Args: Record<string, never>; Returns: AdminBuildRow[] }
      cancel_build_request: { Args: { p_id: string }; Returns: undefined }
      can_use_vault: { Args: { p_workspace_id: string }; Returns: boolean }
      save_brand_login: { Args: { p_brand_id: string; p_label: string; p_login_url: string; p_username: string; p_password: string | null; p_studio_url: string | null }; Returns: undefined }
      reveal_brand_password: { Args: { p_brand_id: string }; Returns: string | null }
      set_vault_access: { Args: { p_workspace_id: string; p_user_id: string; p_on: boolean }; Returns: undefined }
      set_prompt_reference: { Args: { p_id: string; p_on: boolean }; Returns: undefined }
      get_shared_preview: { Args: { p_slug: string }; Returns: Json }
      find_shared_previews: { Args: { p_query: string; p_place?: string | null }; Returns: Json }
      can_send_email: { Args: { p_workspace_id: string }; Returns: boolean }
      name_share_link: { Args: { p_preview_id: string }; Returns: string }
      my_preview_feedback: { Args: { p_slug: string; p_visitor_id: string }; Returns: Json }
      offer_clock: { Args: { p_slug: string; p_offer_key: string }; Returns: Json }
      offer_mark: { Args: { p_slug: string; p_offer_key: string; p_what: string; p_days?: number; p_snapshot?: Json; p_email?: string | null }; Returns: Json }
      touch_preview_presence: { Args: { p_slug: string; p_visitor_id: string; p_visitor_name?: string | null; p_screen?: string | null; p_device?: string | null }; Returns: undefined }
      record_preview_response: {
        Args: {
          p_slug: string
          p_kind: string
          p_component_id?: string | null
          p_component_name?: string | null
          p_visitor_id?: string | null
          p_visitor_name?: string | null
          p_visitor_email?: string | null
          p_data?: Json
        }
        Returns: undefined
      }
    }
    Enums: {
      workspace_role: WorkspaceRole
      project_status: ProjectStatus
      preview_status: PreviewStatus
    }
    CompositeTypes: { [_ in never]: never }
  }
}
