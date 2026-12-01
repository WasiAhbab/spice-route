package com.spiceroute.orders;

import org.springframework.jdbc.core.ColumnMapRowMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;

final class OrderRows {
    private OrderRows() {}

    static final ColumnMapRowMapper JSON_COLUMNS =
            new ColumnMapRowMapper() {
                @Override
                protected Object getColumnValue(ResultSet result, int column) throws SQLException {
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
