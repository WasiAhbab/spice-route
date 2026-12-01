package com.spiceroute.orders;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.ColumnMapRowMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;

final class OrderRows {
    private OrderRows() {}
    private static final ObjectMapper JSON = new ObjectMapper();

    static final ColumnMapRowMapper JSON_COLUMNS =
            new ColumnMapRowMapper() {
                @Override
                protected Object getColumnValue(ResultSet result, int column) throws SQLException {
                    if ("jsonb".equals(result.getMetaData().getColumnTypeName(column))) {
                        try {
                            String value = result.getString(column);
                            return value == null ? null : JSON.readTree(value);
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
