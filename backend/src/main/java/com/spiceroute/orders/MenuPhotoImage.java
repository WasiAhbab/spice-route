package com.spiceroute.orders;

import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

final class MenuPhotoImage {
    private static final int MAX_EDGE = 1200;
    private static final int MAX_PIXELS = 16_000_000;
    private static final int MAX_BYTES = 524288;

    private MenuPhotoImage() {}

    static byte[] normalize(InputStream input) throws IOException {
        try (var stream = new MemoryCacheImageInputStream(input)) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw invalidPhoto();
            var reader = readers.next();
            try {
                if (!"JPEG".equalsIgnoreCase(reader.getFormatName())
                        && !"PNG".equalsIgnoreCase(reader.getFormatName())) throw invalidPhoto();

                reader.setInput(stream, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width < 1 || height < 1 || (long) width * height > MAX_PIXELS) {
                    throw new IllegalArgumentException("Choose a photo with fewer than 16 million pixels.");
                }
                var params = reader.getDefaultReadParam();
                int longest = Math.max(width, height);
                int sample = Math.max(1, longest / MAX_EDGE);
                params.setSourceSubsampling(sample, sample, 0, 0);
                double scale = Math.min(1, (double) MAX_EDGE / longest);
                return encode(reader.read(0, params), Math.max(1, (int) Math.round(width * scale)),
                    Math.max(1, (int) Math.round(height * scale)));
            } finally {
                reader.dispose();
            }
        }
    }

    private static byte[] encode(BufferedImage image, int width, int height) throws IOException {
        var photo = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        var graphics = photo.createGraphics();
        try {
            graphics.setColor(new Color(247, 246, 241));
            graphics.fillRect(0, 0, width, height);
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.drawImage(image, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
            image.flush();
        }

        // Re-encode pixels only to strip metadata and keep the stored file within its limit.
        var writers = ImageIO.getImageWritersByFormatName("jpeg");
        if (!writers.hasNext()) throw new IOException("JPEG writer unavailable");
        var writer = writers.next();
        try {
            var params = writer.getDefaultWriteParam();
            params.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            for (float quality : new float[] {0.88f, 0.74f, 0.58f, 0.45f}) {
                var bytes = new ByteArrayOutputStream();
                try (var output = new MemoryCacheImageOutputStream(bytes)) {
                    writer.setOutput(output);
                    params.setCompressionQuality(quality);
                    writer.write(null, new IIOImage(photo, null, null), params);
                }
                if (bytes.size() <= MAX_BYTES) return bytes.toByteArray();
            }
            throw new IllegalArgumentException("Choose a smaller photo.");
        } finally {
            writer.dispose();
            photo.flush();
        }
    }

    static IllegalArgumentException invalidPhoto() {
        return new IllegalArgumentException("Choose a valid JPG, PNG, or WebP photo.");
    }
}
