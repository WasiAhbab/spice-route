package com.spiceroute.orders;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import org.springframework.jdbc.core.ColumnMapRowMapper;

final class OrderRows {
  private OrderRows() {}

  private static final ObjectMapper JSON =
      new ObjectMapper().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);

  static final ColumnMapRowMapper JSON_COLUMNS =
      new ColumnMapRowMapper() {
        @Override
        protected Object getColumnValue(ResultSet result, int column) throws SQLException {
          if ("jsonb".equals(result.getMetaData().getColumnTypeName(column))) {
            try {
              String value = result.getString(column);
              // Read into ordinary Java collections. A JsonNode from the legacy Jackson 2
              // mapper is serialized by Spring's Jackson 3 mapper as bean properties, not JSON
              // arrays/objects, which breaks menu option consumers in the browser.
              return value == null ? null : JSON.readValue(value, Object.class);
            } catch (JsonProcessingException error) {
              throw new SQLException("Invalid order JSON", error);
            }
          }
          if (result.getMetaData().getColumnType(column) != Types.ARRAY) {
            return super.getColumnValue(result, column);
          }
          // Convert PostgreSQL driver objects before the result is handed to Jackson.
          var array = result.getArray(column);
          if (array == null) return null;
          try {
            return array.getArray();
          } finally {
            array.free();
          }
        }
      };
}
