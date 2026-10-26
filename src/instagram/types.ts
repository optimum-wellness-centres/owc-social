export type ContainerStatus = "IN_PROGRESS" | "FINISHED" | "ERROR" | "EXPIRED" | "PUBLISHED";

export interface MeResponse {
  user_id: string;
  username: string;
  account_type?: string;
  name?: string;
  followers_count?: number;
  media_count?: number;
}

export interface ContainerInfo {
  id: string;
  status_code: ContainerStatus;
  status?: string;
}

export interface PublishLimit {
  quota_usage: number;
  config: { quota_total: number; quota_duration: number };
}

export interface MediaInfo {
  id: string;
  permalink?: string;
  media_product_type?: string;
  media_type?: string;
  timestamp?: string;
}

export interface MetaErrorBody {
  error: {
    message: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    error_user_title?: string;
    error_user_msg?: string;
    fbtrace_id?: string;
  };
}
