using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace KampongHarvest
{
    static class Program
    {
        private static readonly Dictionary<string, string> MimeTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            [".html"] = "text/html; charset=utf-8",
            [".js"]   = "application/javascript; charset=utf-8",
            [".css"]  = "text/css; charset=utf-8",
            [".json"] = "application/json; charset=utf-8",
            [".png"]  = "image/png",
            [".jpg"]  = "image/jpeg",
            [".jpeg"] = "image/jpeg",
            [".svg"]  = "image/svg+xml",
            [".glb"]  = "model/gltf-binary",
            [".gltf"] = "model/gltf+json",
            [".wav"]  = "audio/wav",
            [".mp3"]  = "audio/mpeg",
            [".ico"]  = "image/x-icon",
            [".woff2"]= "font/woff2",
        };

        private static string LogPath;

        private static void Log(string msg)
        {
            try { File.AppendAllText(LogPath, $"[{DateTime.Now:HH:mm:ss}] {msg}\r\n"); } catch { }
        }

        [STAThread]
        static void Main()
        {
            string appData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KampongHarvestApp");
            Directory.CreateDirectory(appData);
            LogPath = Path.Combine(appData, "launcher.log");

            try
            {
                string baseDir = AppContext.BaseDirectory;
                string publicDir = Path.Combine(baseDir, "public");
                if (!Directory.Exists(publicDir))
                {
                    string parentPublic = Path.GetFullPath(Path.Combine(baseDir, "..", "public"));
                    if (Directory.Exists(parentPublic)) publicDir = parentPublic;
                }
                if (!Directory.Exists(publicDir))
                {
                    MessageBox.Show(
                        $"Could not find the 'public' game folder next to KampongHarvest.exe.\n\nLooked in:\n{baseDir}",
                        "Kampong Harvest — Missing Files",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                // Clear stale lock if any and isolate each launch profile cleanly so double-click always opens visibly
                string profileDir = Path.Combine(appData, "profile_" + Process.GetCurrentProcess().Id);
                Directory.CreateDirectory(profileDir);

                int port = GetFreePort();
                string url = $"http://127.0.0.1:{port}/";
                Log($"Starting server at {url} serving {publicDir}");

                var listener = new HttpListener();
                listener.Prefixes.Add(url);
                listener.Start();

                using var cts = new CancellationTokenSource();
                long requestCount = 0;
                DateTime lastRequest = DateTime.UtcNow;

                var serverTask = Task.Run(async () =>
                {
                    while (!cts.IsCancellationRequested)
                    {
                        HttpListenerContext ctx;
                        try { ctx = await listener.GetContextAsync(); }
                        catch { break; }

                        Interlocked.Increment(ref requestCount);
                        lastRequest = DateTime.UtcNow;

                        _ = Task.Run(() =>
                        {
                            try
                            {
                                string rel = Uri.UnescapeDataString(ctx.Request.Url.AbsolutePath.TrimStart('/'));
                                if (string.IsNullOrEmpty(rel)) rel = "index.html";
                                string full = Path.GetFullPath(Path.Combine(publicDir, rel.Replace('/', Path.DirectorySeparatorChar)));

                                if (!full.StartsWith(Path.GetFullPath(publicDir), StringComparison.OrdinalIgnoreCase) || !File.Exists(full))
                                {
                                    ctx.Response.StatusCode = 404;
                                    ctx.Response.Close();
                                    return;
                                }

                                string ext = Path.GetExtension(full);
                                ctx.Response.ContentType = MimeTypes.TryGetValue(ext, out var mt) ? mt : "application/octet-stream";
                                ctx.Response.Headers["Cache-Control"] = "no-cache";
                                byte[] bytes = File.ReadAllBytes(full);
                                ctx.Response.ContentLength64 = bytes.Length;
                                ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
                                ctx.Response.Close();
                            }
                            catch (Exception ex)
                            {
                                Log("HTTP error: " + ex.Message);
                                try { ctx.Response.StatusCode = 500; ctx.Response.Close(); } catch { }
                            }
                        }, cts.Token);
                    }
                });

                var proc = LaunchBrowserApp(url, profileDir);
                if (proc != null)
                {
                    Log($"Launched browser PID={proc.Id}");
                    // Wait until window closes; if browser handed off to an existing process quickly, keep server alive!
                    var startTime = DateTime.UtcNow;
                    proc.WaitForExit();
                    double ranSec = (DateTime.UtcNow - startTime).TotalSeconds;
                    Log($"Browser PID={proc.Id} exited after {ranSec:F1}s (requests={requestCount})");

                    if (ranSec < 5.0)
                    {
                        // Handed off to existing browser tab — keep serving while idle < 15 minutes
                        while ((DateTime.UtcNow - lastRequest).TotalMinutes < 15)
                            Thread.Sleep(2000);
                    }
                }
                else
                {
                    Log("Fallback opened default browser; keeping server alive.");
                    MessageBox.Show(
                        $"Kampong Harvest is running at:\n{url}\n\nClick OK when you finish playing to close the game server.",
                        "Kampong Harvest — JUPE STUDIO",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information
                    );
                }

                cts.Cancel();
                try { listener.Stop(); } catch { }
                try { Directory.Delete(profileDir, true); } catch { }
            }
            catch (Exception ex)
            {
                Log("FATAL: " + ex);
                MessageBox.Show(
                    "Kampong Harvest could not start:\n\n" + ex.Message + "\n\nLog: " + LogPath,
                    "Kampong Harvest Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }

        private static int GetFreePort()
        {
            var l = new TcpListener(IPAddress.Loopback, 0);
            l.Start();
            int port = ((IPEndPoint)l.LocalEndpoint).Port;
            l.Stop();
            return port;
        }

        private static Process LaunchBrowserApp(string url, string profileDir)
        {
            // Prefer Chrome first, then Edge — both with clean flags so window pops up visibly right away!
            string[] candidates =
            {
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
            };

            foreach (var exe in candidates)
            {
                if (File.Exists(exe))
                {
                    string args =
                        $"--app=\"{url}\" " +
                        $"--new-window " +
                        $"--no-first-run " +
                        $"--no-default-browser-check " +
                        $"--disable-session-crashed-bubble " +
                        $"--window-size=1280,760 " +
                        $"--user-data-dir=\"{profileDir}\"";
                    var psi = new ProcessStartInfo
                    {
                        FileName = exe,
                        Arguments = args,
                        UseShellExecute = false
                    };
                    var p = Process.Start(psi);
                    if (p != null) return p;
                }
            }

            Process.Start(new ProcessStartInfo { FileName = url, UseShellExecute = true });
            return null;
        }
    }
}
