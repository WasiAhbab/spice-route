package com.spiceroute.orders;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class OrderRowsTest {
  @Test
  void jsonbArraysAreReturnedAsJsonCollections() throws Exception {
    ResultSet result = mock(ResultSet.class);
    ResultSetMetaData metadata = mock(ResultSetMetaData.class);
    when(result.getMetaData()).thenReturn(metadata);
    when(metadata.getColumnCount()).thenReturn(1);
    when(metadata.getColumnLabel(1)).thenReturn("modifier_groups");
    when(metadata.getColumnTypeName(1)).thenReturn("jsonb");
    when(result.getString(1))
        .thenReturn("[{\"id\":\"group-id\",\"name\":\"Size\",\"options\":[]}]");

    Map<String, Object> row = OrderRows.JSON_COLUMNS.mapRow(result, 1);

    List<?> groups = assertInstanceOf(List.class, row.get("modifier_groups"));
    Map<?, ?> group = assertInstanceOf(Map.class, groups.getFirst());
    assertEquals("Size", group.get("name"));
  }
}
