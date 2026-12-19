import { isValidDateString } from "@/lib/domain/dates";

export type CustomFieldType =
  | "text"
  | "number"
  | "date"
  | "checkbox"
  | "select"
  | "multi_select"
  | "url";

export interface CustomFieldOption {
  id: string;
  label: string;
  color: string;
}

export interface CustomFieldDefinition {
  key: string;
  name: string;
  type: CustomFieldType;
  options: CustomFieldOption[];
  isRequired: boolean;
  isArchived?: boolean;
}

export interface CustomValuesValidationResult {
  valid: boolean;
  sanitized: Record<string, unknown>;
  errors: string[];
}

function isValidHttpUrl(val: string): boolean {
  try {
    const u = new URL(val);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateCustomValues(
  fields: CustomFieldDefinition[],
  rawValues: Record<string, unknown> | undefined | null,
  options?: { enforceRequired?: boolean }
): CustomValuesValidationResult {
  const input = rawValues ?? {};
  const errors: string[] = [];
  const sanitized: Record<string, unknown> = {};
  const activeFields = fields.filter((f) => !f.isArchived);
  const fieldByKey = new Map(activeFields.map((f) => [f.key, f]));

  for (const [key, val] of Object.entries(input)) {
    const field = fieldByKey.get(key);
    if (!field) {
      errors.push(`Unknown or archived custom field key: "${key}"`);
      continue;
    }

    if (val === null || val === undefined || val === "") {
      continue;
    }

    switch (field.type) {
      case "text": {
        if (typeof val !== "string") {
          errors.push(`Field "${field.name}" must be text`);
        } else {
          sanitized[key] = val;
        }
        break;
      }
      case "url": {
        if (typeof val !== "string" || !isValidHttpUrl(val)) {
          errors.push(`Field "${field.name}" must be a valid http(s) URL`);
        } else {
          sanitized[key] = val;
        }
        break;
      }
      case "number": {
        const num = typeof val === "number" ? val : Number(val);
        if (typeof val === "boolean" || !Number.isFinite(num)) {
          errors.push(`Field "${field.name}" must be a finite number`);
        } else {
          sanitized[key] = num;
        }
        break;
      }
      case "date": {
        if (typeof val !== "string" || !isValidDateString(val)) {
          errors.push(`Field "${field.name}" must be a valid YYYY-MM-DD date`);
        } else {
          sanitized[key] = val;
        }
        break;
      }
      case "checkbox": {
        if (typeof val !== "boolean") {
          errors.push(`Field "${field.name}" must be a boolean`);
        } else {
          sanitized[key] = val;
        }
        break;
      }
      case "select": {
        if (typeof val !== "string") {
          errors.push(`Field "${field.name}" must be an option id string`);
          break;
        }
        const match = field.options.find(
          (o) => o.id === val || o.label === val
        );
        if (!match) {
          errors.push(`Field "${field.name}" has invalid option "${val}"`);
        } else {
          sanitized[key] = match.id;
        }
        break;
      }
      case "multi_select": {
        if (!Array.isArray(val)) {
          errors.push(`Field "${field.name}" must be an array of options`);
          break;
        }
        const resolvedIds: string[] = [];
        for (const item of val) {
          if (typeof item !== "string") {
            errors.push(`Field "${field.name}" options must be strings`);
            break;
          }
          const match = field.options.find(
            (o) => o.id === item || o.label === item
          );
          if (!match) {
            errors.push(`Field "${field.name}" has invalid option "${item}"`);
          } else if (!resolvedIds.includes(match.id)) {
            resolvedIds.push(match.id);
          }
        }
        sanitized[key] = resolvedIds;
        break;
      }
    }
  }

  if (options?.enforceRequired) {
    for (const field of activeFields) {
      if (field.isRequired && sanitized[field.key] === undefined) {
        errors.push(`Required custom field "${field.name}" is missing`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    sanitized,
    errors,
  };
}
