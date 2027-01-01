// Adds the compiled code to the app and signs it with an APK Signature Scheme v2 signature, which every Android from 7.0 reads.
// Run by android/build.mjs:  java -cp apksig.jar android/Pack.java <linked.apk> <classes.dex> <out.apk> <keystore.p12> <password file> <min sdk>
import com.android.apksig.ApkSigner;
import java.io.*;
import java.nio.file.*;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.zip.*;

public class Pack {
    public static void main(String[] a) throws Exception {
        File linked = new File(a[0]), dex = new File(a[1]), out = new File(a[2]), ks = new File(a[3]);
        char[] pass = Files.readString(Path.of(a[4])).trim().toCharArray(); int minSdk = Integer.parseInt(a[5]);
        File unsigned = new File(out.getPath() + ".unsigned");
        // Entries kept uncompressed start on a 4-byte boundary, as Android requires (what zipalign does)
        final long[] at = { 0 };
        OutputStream file = new FilterOutputStream(new BufferedOutputStream(new FileOutputStream(unsigned))) {
            @Override public void write(int b) throws IOException { out.write(b); at[0]++; }
            @Override public void write(byte[] b, int o, int n) throws IOException { out.write(b, o, n); at[0] += n; }
        };
        try (ZipFile in = new ZipFile(linked); ZipOutputStream z = new ZipOutputStream(file)) {
            for (ZipEntry e : Collections.list(in.entries())) {
                ZipEntry n = new ZipEntry(e.getName()); n.setTime(315532800000L);
                if (e.getMethod() == ZipEntry.STORED) {
                    n.setMethod(ZipEntry.STORED); n.setSize(e.getSize()); n.setCompressedSize(e.getSize()); n.setCrc(e.getCrc());
                    z.flush(); long start = at[0] + 30 + e.getName().getBytes("UTF-8").length; int pad = 6; while ((start + pad) % 4 != 0) pad++;
                    byte[] x = new byte[pad]; x[0] = (byte) 0x35; x[1] = (byte) 0xd9; x[2] = (byte) (pad - 4); x[4] = 4; n.setExtra(x); // padding field 0xd935, as apksigner writes
                }
                z.putNextEntry(n); try (InputStream s = in.getInputStream(e)) { s.transferTo(z); } z.closeEntry();
            }
            ZipEntry d = new ZipEntry("classes.dex"); d.setTime(315532800000L); z.putNextEntry(d); Files.copy(dex.toPath(), z); z.closeEntry();
        }
        KeyStore k = KeyStore.getInstance("PKCS12"); try (InputStream s = new FileInputStream(ks)) { k.load(s, pass); }
        String alias = k.aliases().nextElement(); PrivateKey key = (PrivateKey) k.getKey(alias, pass); X509Certificate cert = (X509Certificate) k.getCertificate(alias);
        ApkSigner.SignerConfig signer = new ApkSigner.SignerConfig.Builder("PONMUDI", key, List.of(cert)).build();
        new ApkSigner.Builder(List.of(signer)).setInputApk(unsigned).setOutputApk(out).setMinSdkVersion(minSdk)
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setCreatedBy("Ponmudi").build().sign();
        unsigned.delete();
        System.out.println("signed " + out + " " + (out.length() / 1000000) + " MB");
    }
}
