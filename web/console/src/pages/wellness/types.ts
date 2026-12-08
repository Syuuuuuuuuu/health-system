// These additive types mirror the wellness API contract. The repository's
// existing generated schema remains untouched until its generator is available.
export interface HealthSummary {
  generated_at:string; timezone:string; start:string; end:string;
  metrics: {name:string;unit:string;days:number;coverage:number;latest_date:string;latest_value:number|null;recent_mean:number|null;previous_mean:number|null;change_percent:number|null;trend:string;points:{metric:string;date:string;value:number;source:string}[]}[];
  forecasts:{metric:string;status:string;method:string;points:{date:string;value:number;lower:number;upper:number}[]}[];
  limitations:string[];
}
export interface AISettings {enabled:boolean;provider:string;model:string;revision:string;configured:boolean}
export interface HealthReport {text:string;provider:string;model:string;generated_at:string;evidence_generated_at:string;limitations:string[]}
