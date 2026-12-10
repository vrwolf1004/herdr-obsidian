mod core;
mod extend;
#[cfg(test)]
mod testutil;

fn main() -> std::process::ExitCode {
    extend::app::main()
}
