
import { customType } from "drizzle-orm/pg-core";

// PostGIS geography(Point, 4326)
// We retain the database value as a string.
// Actual geographic operations will use PostGIS SQL functions.

export const geographyPoint = customType<{
  data: string;
  driverData: string;
}>({
  dataType() {
    return "geography(Point, 4326)";
  },
});
