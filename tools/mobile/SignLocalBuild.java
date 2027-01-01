import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;

import java.io.File;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.List;

/** Test packages only. The builder creates a fresh temporary identity. */
public final class SignLocalBuild {
    public static void main(String[] args) throws Exception {
        KeyStore keys = KeyStore.getInstance("PKCS12");
        char[] pass = new String(System.in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8).toCharArray();
        try (InputStream stream = Files.newInputStream(Path.of(args[0]))) {
            keys.load(stream, pass);
        }
        PrivateKey key = (PrivateKey) keys.getKey("local-test", pass);
        Arrays.fill(pass, '\0');
        X509Certificate cert = (X509Certificate) keys.getCertificate("local-test");
        var config = new ApkSigner.SignerConfig.Builder("local-test", key, List.of(cert)).build();
        for (int i = 1; i < args.length; i += 2) {
            File out = new File(args[i+1]);
            new ApkSigner.Builder(List.of(config))
                .setInputApk(new File(args[i])).setOutputApk(out)
                .setMinSdkVersion(26).setV1SigningEnabled(false)
                .setV2SigningEnabled(true).setV3SigningEnabled(true).setV4SigningEnabled(false)
                .build().sign();
            var result = new ApkVerifier.Builder(out).setMinCheckedPlatformVersion(26).build().verify();
            if (!result.isVerified() || !result.isVerifiedUsingV2Scheme() || !result.isVerifiedUsingV3Scheme())
                throw new IllegalStateException("The new test package did not verify.");
        }
    }
}
