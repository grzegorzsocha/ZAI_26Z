export interface Series {
  id: number;
  name: string;
  minValue: number;
  maxValue: number;
  color: string;
  icon?: string | null;
  unit?: string | null;
  createdAt?: string;
}

export interface SeriesInput {
  name: string;
  minValue: number;
  maxValue: number;
  color: string;
  icon?: string | null;
  unit?: string | null;
}

export interface Sensor {
  id: number;
  name: string;
  seriesId: number;
  createdAt: string;
  lastMeasurementAt: string | null;
}

export interface SensorCreated extends Sensor {
  apiKey: string;
}

export interface Measurement {
  id: number;
  seriesId: number;
  sensorId: number | null;
  value: number;
  timestamp: string;
}

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  errors?: Array<{ field: string; message: string }>;
}
